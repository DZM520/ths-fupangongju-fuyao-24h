/* ============================================================
 * block-drag.js — 全站区块鼠标拖拽改尺寸（单源实现）
 *
 * 拖右缘改宽 / 拖下缘改高 / 拖右下角同时改宽高；
 * 桌面端（>=981px）生效，宽度高度以 px 持久化在
 * localStorage['fuyao_dash_theme'].blockBoxes[key] = {w,h}
 * 多列 grid 区块通过重分配 grid-template-columns 改占比；
 * 24h 记录列表（.sidebar）通过 --bk-side-w 改左列宽，主区自动让位。
 * 旧百分比 blockSizes 不再生效，统一清除 zoom。
 * ============================================================ */
(function () {
  'use strict';
  if (window.FuyaoBlockResize) return;

  var KEY = 'fuyao_dash_theme';
  var SEL = '.panel,.card,.ov-box,.idx-card,.qcell,.stat-cell,.mini-list,.kline-wrap,.sidebar';
  var MIN_DESKTOP = 981;
  var MIN_W = 220;
  var MIN_SIB = 220;

  var layer = null, outline = null, tipEl = null, styleEl = null;
  var handles = {};
  var appliedEls = [];
  var modifiedParents = [];
  var sidebarShell = null;
  var dragState = null;
  var lastPath = '';
  var lastDesktop = null;
  var resizeTimer = 0;
  var posRaf = 0;
  var inited = false;
  var active = false;

  function isDesktop() {
    return (window.innerWidth || 0) >= MIN_DESKTOP;
  }

  function pageKeyOf() {
    return (location.pathname || 'page').replace(/[^\w]/g, '_');
  }

  function selectorList() {
    return SEL.split(',');
  }

  function topBlocks() {
    var els = Array.prototype.slice.call(document.querySelectorAll(SEL));
    return els.filter(function (el) {
      var p = el.parentElement;
      while (p && p !== document.body) {
        if (p.matches && p.matches(SEL)) return false;
        p = p.parentElement;
      }
      return true;
    });
  }

  function visibleBlocks() {
    return topBlocks().filter(function (el) {
      var r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      var cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    });
  }

  /* 只有接入区块系统的页面（有主题设置区块宿主）才启用；笔记页等无宿主页面保持惰性 */
  function hasBlockUi() {
    return !!(document.getElementById('setBlocks') || document.getElementById('stBlocks') || document.getElementById('stPanel'));
  }

  function blockKeyOf(el) {
    var sels = selectorList();
    var matched = [];
    var i, sel, list, idx;
    for (i = 0; i < sels.length; i++) {
      sel = sels[i];
      if (el.matches && el.matches(sel)) matched.push(sel);
    }
    sel = matched[0] || 'el';
    list = Array.prototype.slice.call(document.querySelectorAll(sel));
    idx = list.indexOf(el);
    if (idx < 0) idx = 0;
    return pageKeyOf() + '::' + sel + '::' + idx;
  }

  function loadTheme() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return {};
      var t = JSON.parse(raw);
      return t && typeof t === 'object' ? t : {};
    } catch (e) { return {}; }
  }

  function saveTheme(t) {
    try {
      t._mt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(t));
    } catch (e) {}
  }

  function zoomScale() {
    try {
      var z = parseFloat(getComputedStyle(document.body).zoom);
      if (z && z > 0) return z;
    } catch (e) {}
    try {
      var z2 = parseFloat(document.body.style.zoom);
      if (z2 && z2 > 0) return z2;
    } catch (e) {}
    return 1;
  }

  function clamp(v, lo, hi) {
    if (hi < lo) hi = lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
    });
  }

  function contentWidth(p) {
    if (!p) return 0;
    var cs = getComputedStyle(p);
    var z = zoomScale();
    var w = (p.getBoundingClientRect().width / z) - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    return Math.max(0, w);
  }

  function markApplied(el) {
    if (appliedEls.indexOf(el) < 0) appliedEls.push(el);
  }

  function modifyGrid(p, value) {
    var i, found = false;
    for (i = 0; i < modifiedParents.length; i++) {
      if (modifiedParents[i].p === p) { found = true; break; }
    }
    if (!found) modifiedParents.push({ p: p, orig: p.style.gridTemplateColumns });
    p.style.gridTemplateColumns = value;
  }

  function gridRowInfo(el) {
    var p = el.parentElement;
    if (!p) return null;
    var cs = getComputedStyle(p);
    if (cs.display.indexOf('grid') < 0) return null;
    var tracks = (cs.gridTemplateColumns || '').trim().split(/\s+/).filter(Boolean);
    if (tracks.length < 2) return null;
    var r = el.getBoundingClientRect();
    var sibs = Array.prototype.slice.call(p.children).filter(function (c) {
      if (c === el) return true;
      var cr = c.getBoundingClientRect();
      return cr.width > 1 && cr.height > 1 && Math.abs(cr.top - r.top) < 8;
    });
    if (sibs.length < 2) return null;
    sibs.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
    var idx = sibs.indexOf(el);
    if (idx < 0) return null;
    return {
      p: p,
      idx: idx,
      count: sibs.length,
      gap: parseFloat(cs.columnGap) || 0,
      rowWidth: contentWidth(p)
    };
  }

  function widthRange(el) {
    var z = zoomScale();
    var r = el.getBoundingClientRect();
    var cur = r.width / z;
    if (el.classList.contains('sidebar')) {
      var shell = el.parentElement || document.querySelector('.shell');
      var sw = shell ? (shell.getBoundingClientRect().width / z) : 1320;
      var gap = shell ? (parseFloat(getComputedStyle(shell).columnGap) || 14) : 14;
      var maxS = Math.max(200, sw - gap - 480);
      return { min: 160, max: Math.max(160, maxS), cur: cur };
    }
    var info = gridRowInfo(el);
    if (info && info.count === 2) {
      var max = info.rowWidth - info.gap - MIN_SIB;
      max = Math.max(MIN_SIB, max);
      return { min: MIN_SIB, max: max, cur: cur };
    }
    var maxW = contentWidth(el.parentElement);
    if (!maxW) maxW = cur;
    var min = Math.min(MIN_W, maxW);
    return { min: min, max: Math.max(min, maxW), cur: cur };
  }

  function heightRange(el) {
    var z = zoomScale();
    var r = el.getBoundingClientRect();
    var cur = r.height / z;
    var min = cur < 80 ? Math.max(36, cur) : 120;
    var noScroll = document.documentElement.scrollHeight <= window.innerHeight + 8;
    var max = noScroll ? Math.max(min, (window.innerHeight - r.top - 12) / z) : 4000;
    if (cur < 100) max = Math.min(max, cur + 160);
    if (max < cur) max = cur;
    max = Math.max(min, max);
    return { min: min, max: max, cur: cur };
  }

  function paintSidebarWidth(el, w) {
    var shell = el.parentElement || document.querySelector('.shell');
    if (!shell) return;
    sidebarShell = shell;
    shell.style.setProperty('--bk-side-w', Math.round(w) + 'px');
  }

  function paintWidth(el, w) {
    if (el.classList.contains('sidebar')) {
      paintSidebarWidth(el, w);
      return;
    }
    var info = gridRowInfo(el);
    if (info && info.count === 2) {
      modifyGrid(info.p, info.idx === 0
        ? (Math.round(w) + 'px minmax(0,1fr)')
        : ('minmax(0,1fr) ' + Math.round(w) + 'px'));
      return;
    }
    el.style.setProperty('width', Math.round(w) + 'px', 'important');
    /* 原本靠 margin:auto 居中的块（如 24h 操作栏），改宽后固定左缘，避免拖右边却两边一起缩 */
    el.style.setProperty('margin-left', '0', 'important');
    markApplied(el);
  }

  function paintHeight(el, h) {
    if (el.classList.contains('sidebar')) return;
    el.style.setProperty('height', Math.round(h) + 'px', 'important');
    markApplied(el);
    try {
      var pcs = getComputedStyle(el.parentElement);
      if (pcs.display.indexOf('flex') >= 0 && pcs.flexDirection === 'column') {
        el.style.setProperty('flex', '0 0 auto', 'important');
      }
    } catch (e) {}
    try {
      if (el.scrollHeight > el.clientHeight + 2) el.style.setProperty('overflow', 'auto', 'important');
    } catch (e) {}
  }

  function clearApplied() {
    var i, el;
    for (i = 0; i < appliedEls.length; i++) {
      el = appliedEls[i];
      el.style.removeProperty('width');
      el.style.removeProperty('height');
      el.style.removeProperty('flex');
      el.style.removeProperty('overflow');
      el.style.removeProperty('margin-left');
    }
    appliedEls = [];
    for (i = 0; i < modifiedParents.length; i++) {
      var p = modifiedParents[i].p;
      if (modifiedParents[i].orig) p.style.gridTemplateColumns = modifiedParents[i].orig;
      else p.style.removeProperty('grid-template-columns');
    }
    modifiedParents = [];
    if (sidebarShell) {
      sidebarShell.style.removeProperty('--bk-side-w');
      sidebarShell = null;
    }
    try {
      var blocks = topBlocks();
      for (i = 0; i < blocks.length; i++) blocks[i].style.removeProperty('zoom');
    } catch (e) {}
  }

  function applyBox(el, b) {
    if (!b) return;
    var isSide = el.classList.contains('sidebar');
    if (isSide) {
      if (b.w) {
        var swr = widthRange(el);
        paintSidebarWidth(el, clamp(b.w, swr.min, swr.max));
      }
      return;
    }
    if (b.w) {
      var wr = widthRange(el);
      paintWidth(el, clamp(b.w, wr.min, wr.max));
    }
    if (b.h) {
      var hr = heightRange(el);
      paintHeight(el, clamp(b.h, hr.min, hr.max));
    }
  }

  /* ---------- 手柄层 ---------- */
  function ensureUi() {
    if (styleEl && !styleEl.isConnected) styleEl = null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'fnBlockDragCss';
      styleEl.textContent = [
        '#fnBlockDragLayer{position:fixed;inset:0;pointer-events:none;z-index:26}',
        '.fn-bk-h{position:fixed;pointer-events:auto;background:transparent;touch-action:none;z-index:1}',
        '.fn-bk-h-r{width:10px;cursor:ew-resize}',
        '.fn-bk-h-b{height:10px;cursor:ns-resize}',
        '.fn-bk-h-c{width:16px;height:16px;cursor:nwse-resize}',
        '.fn-bk-h-c::after{content:"";display:block;width:9px;height:9px;margin:4px 0 0 4px;border-right:2px solid rgba(232,101,58,.55);border-bottom:2px solid rgba(232,101,58,.55);border-radius:0 0 3px 0;opacity:.75;transition:opacity .15s,border-color .15s}',
        '.fn-bk-h:hover{background:rgba(255,122,61,.10)}',
        '.fn-bk-h-c:hover::after{opacity:1;border-color:#ff7a3d}',
        '.fn-bk-h.fn-bk-active{background:rgba(255,122,61,.18)}',
        '#fnBlockDragOutline{position:fixed;pointer-events:none;border:2px solid #ff7a3d;border-radius:12px;box-shadow:0 0 0 3px rgba(255,122,61,.14);z-index:27;display:none;box-sizing:border-box}',
        '#fnBlockDragTip{position:fixed;z-index:28;pointer-events:none;background:#1f2329;color:#fff;font:600 11px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:4px 8px;border-radius:6px;display:none;white-space:nowrap}',
        '.fn-bk-tip{font-size:11px;line-height:1.6;opacity:.72;margin:0 0 8px}',
        '.fn-bk-tip b{font-weight:600}',
        '.fn-bk-list{display:flex;flex-direction:column;gap:6px}',
        '.fn-bk-row{display:flex;align-items:center;gap:8px;font-size:12px;padding:5px 8px;background:rgba(128,128,128,.10);border-radius:8px}',
        '.fn-bk-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.fn-bk-dim{flex:none;font-size:11px;opacity:.68;font-variant-numeric:tabular-nums}',
        '.fn-bk-reset{flex:none;border:0;background:rgba(232,101,58,.16);color:#e8653a;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer;font-family:inherit}'
      ].join('');
      document.head.appendChild(styleEl);
    }
    if (layer && (!layer.isConnected || !outline || !outline.isConnected || !tipEl || !tipEl.isConnected)) {
      layer = null;
      outline = null;
      tipEl = null;
      handles = {};
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'fnBlockDragLayer';
      outline = document.createElement('div');
      outline.id = 'fnBlockDragOutline';
      tipEl = document.createElement('div');
      tipEl.id = 'fnBlockDragTip';
      document.body.appendChild(layer);
      document.body.appendChild(outline);
      document.body.appendChild(tipEl);
    }
  }

  function removeGroup(key) {
    var hg = handles[key];
    if (!hg) return;
    ['r', 'b', 'c'].forEach(function (k) {
      if (hg[k] && hg[k].parentNode) hg[k].parentNode.removeChild(hg[k]);
    });
    delete handles[key];
  }

  function makeHandle(cls, key, title, mode) {
    var d = document.createElement('div');
    d.className = 'fn-bk-h ' + cls;
    d.title = title;
    d.dataset.mode = mode;
    d.addEventListener('pointerdown', function (e) {
      onHandleDown(e, key, mode);
    });
    d.addEventListener('dblclick', function (e) {
      e.preventDefault();
      e.stopPropagation();
      resetKey(key);
    });
    layer.appendChild(d);
    return d;
  }

  function makeGroup(el, key) {
    var isSide = el.classList.contains('sidebar');
    var hg = { el: el, key: key };
    hg.r = makeHandle('fn-bk-h-r', key, '拖动调整宽度', 'w');
    hg.b = isSide ? null : makeHandle('fn-bk-h-b', key, '拖动调整高度', 'h');
    hg.c = makeHandle('fn-bk-h-c', key, isSide ? '拖动调整记录列表宽度（双击复位）' : '拖动同时调整宽高（双击复位）', 'both');
    return hg;
  }

  function positionHandles() {
    if (!layer) return;
    if (!isDesktop()) { layer.style.display = 'none'; return; }
    layer.style.display = 'block';
    Object.keys(handles).forEach(function (key) {
      var hg = handles[key];
      var el = hg.el;
      if (!el || !el.isConnected) { removeGroup(key); return; }
      var r = el.getBoundingClientRect();
      var off = r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth;
      var disp = off ? 'none' : 'block';
      hg.r.style.display = disp;
      if (hg.b) hg.b.style.display = disp;
      hg.c.style.display = disp;
      if (off) return;
      var side = el.classList.contains('sidebar');
      hg.r.style.left = (r.right - 5) + 'px';
      hg.r.style.top = (r.top + 4) + 'px';
      hg.r.style.width = '10px';
      hg.r.style.height = Math.max(6, r.height - 8) + 'px';
      if (hg.b) {
        hg.b.style.left = (r.left + 4) + 'px';
        hg.b.style.top = (r.bottom - 5) + 'px';
        hg.b.style.width = Math.max(6, r.width - 8) + 'px';
        hg.b.style.height = '10px';
      }
      hg.c.style.left = (r.right - 16) + 'px';
      hg.c.style.top = (r.bottom - 16) + 'px';
      hg.c.style.cursor = side ? 'ew-resize' : 'nwse-resize';
    });
  }

  function syncPositions() {
    ensureUi();
    if (!isDesktop()) {
      if (layer) layer.style.display = 'none';
      return;
    }
    var blocks = visibleBlocks();
    var seen = {};
    blocks.forEach(function (el) {
      var key = blockKeyOf(el);
      seen[key] = 1;
      var hg = handles[key];
      if (!hg || hg.el !== el) {
        if (hg) removeGroup(key);
        handles[key] = makeGroup(el, key);
      }
    });
    Object.keys(handles).forEach(function (key) {
      if (!seen[key]) removeGroup(key);
    });
    positionHandles();
  }

  /* ---------- 拖拽 ---------- */
  function showOutline(el, label) {
    ensureUi();
    var r = el.getBoundingClientRect();
    outline.style.display = 'block';
    outline.style.left = r.left + 'px';
    outline.style.top = r.top + 'px';
    outline.style.width = r.width + 'px';
    outline.style.height = r.height + 'px';
    tipEl.style.display = 'block';
    tipEl.textContent = label;
    var tx = Math.min(window.innerWidth - 110, Math.max(8, r.right - 90));
    var ty = Math.max(8, r.top - 28);
    tipEl.style.left = tx + 'px';
    tipEl.style.top = ty + 'px';
  }

  function updateDragVisual() {
    if (!dragState) return;
    var el = dragState.el;
    var r = el.getBoundingClientRect();
    var w = Math.round(r.width / zoomScale());
    var h = Math.round(r.height / zoomScale());
    showOutline(el, dragState.isSide ? ('宽 ' + w + 'px') : (w + ' × ' + h + ' px'));
    positionHandles();
  }

  function onHandleDown(e, key, mode) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (dragState) return;
    var hg = handles[key];
    if (!hg) return;
    var el = hg.el;
    if (!el || !el.isConnected) return;
    e.preventDefault();
    e.stopPropagation();
    var isSide = el.classList.contains('sidebar');
    if (isSide && mode === 'h') return;
    var z = zoomScale();
    var r = el.getBoundingClientRect();
    var wr = widthRange(el);
    var hr = isSide ? { min: r.height / z, max: r.height / z, cur: r.height / z } : heightRange(el);
    dragState = {
      el: el,
      key: key,
      mode: mode,
      startX: e.clientX,
      startY: e.clientY,
      startW: r.width / z,
      startH: r.height / z,
      wRange: wr,
      hRange: hr,
      isSide: isSide,
      zoom: z,
      moved: false,
      handleEl: e.currentTarget
    };
    if (dragState.handleEl) dragState.handleEl.classList.add('fn-bk-active');
    window.addEventListener('pointermove', onDragMove, true);
    window.addEventListener('pointerup', onDragEnd, true);
    window.addEventListener('pointercancel', onDragEnd, true);
    updateDragVisual();
  }

  function onDragMove(e) {
    if (!dragState) return;
    e.preventDefault();
    var d = dragState;
    var z = d.zoom || zoomScale();
    var dx = (e.clientX - d.startX) / z;
    var dy = (e.clientY - d.startY) / z;
    if (Math.abs(e.clientX - d.startX) > 0.5 || Math.abs(e.clientY - d.startY) > 0.5) d.moved = true;
    var mode = d.mode;
    if (d.isSide) {
      if (mode === 'w' || mode === 'both') {
        var sw = clamp(d.startW + dx, d.wRange.min, d.wRange.max);
        paintSidebarWidth(d.el, sw);
      }
      updateDragVisual();
      return;
    }
    if (mode === 'w' || mode === 'both') {
      var w = clamp(d.startW + dx, d.wRange.min, d.wRange.max);
      paintWidth(d.el, w);
    }
    if (mode === 'h' || mode === 'both') {
      var h = clamp(d.startH + dy, d.hRange.min, d.hRange.max);
      paintHeight(d.el, h);
    }
    updateDragVisual();
  }

  function onDragEnd(e) {
    if (!dragState) return;
    var d = dragState;
    dragState = null;
    window.removeEventListener('pointermove', onDragMove, true);
    window.removeEventListener('pointerup', onDragEnd, true);
    window.removeEventListener('pointercancel', onDragEnd, true);
    if (d.handleEl) d.handleEl.classList.remove('fn-bk-active');
    if (outline) outline.style.display = 'none';
    if (tipEl) tipEl.style.display = 'none';
    if (!d.moved) {
      /* 只是点了一下手柄、没有拖动：不写入尺寸，也不触发重排 */
      try { syncPositions(); } catch (e) {}
      return;
    }

    var el = d.el;
    var z = zoomScale();
    var r = el.getBoundingClientRect();
    var theme = loadTheme();
    if (!theme.blockBoxes || typeof theme.blockBoxes !== 'object') theme.blockBoxes = {};
    var old = theme.blockBoxes[d.key] || {};
    var box = {};
    if (d.isSide) {
      box.w = Math.round(r.width / z);
    } else {
      if (d.mode === 'w' || d.mode === 'both') box.w = Math.round(r.width / z);
      else if (old.w) box.w = old.w;
      if (d.mode === 'h' || d.mode === 'both') box.h = Math.round(r.height / z);
      else if (old.h) box.h = old.h;
      if (box.w) {
        var info = gridRowInfo(el);
        if (info && info.count === 2) {
          info.p.children && Array.prototype.forEach.call(info.p.children, function (c) {
            if (c === el) return;
            var k = blockKeyOf(c);
            if (theme.blockBoxes[k]) {
              delete theme.blockBoxes[k].w;
              if (!theme.blockBoxes[k].w && !theme.blockBoxes[k].h) delete theme.blockBoxes[k];
            }
          });
        }
      }
    }
    if (box.w || box.h) theme.blockBoxes[d.key] = box;
    else delete theme.blockBoxes[d.key];
    saveTheme(theme);
    var widthChanged = d.mode === 'w' || d.mode === 'both';
    apply(theme);
    /* 宽度变化后通知图表类页面重新计算画布尺寸（避免溢出/留白） */
    if (widthChanged) {
      try { window.dispatchEvent(new Event('resize')); } catch (err) {}
    }
    syncPositions();
  }

  function resetKey(key) {
    var theme = loadTheme();
    if (theme.blockBoxes) {
      delete theme.blockBoxes[key];
      saveTheme(theme);
    }
    apply(theme);
  }

  /* ---------- 设置面板区块段 ---------- */
  function blockLabel(el, idx) {
    var h = el.querySelector('h2,h3,.nm,.k,.side-title');
    if (h) {
      var mainEl = h.querySelector('.ttl,.title,.name');
      var txt = mainEl ? (mainEl.textContent || '') : '';
      if (!txt) {
        var clone = h.cloneNode(true);
        Array.prototype.slice.call(clone.querySelectorAll('small,.hint,.sub,.meta,time,em')).forEach(function (n) {
          if (n.parentNode) n.parentNode.removeChild(n);
        });
        txt = clone.textContent || '';
      }
      txt = txt.replace(/\s+/g, ' ').replace(/[\s·:：\-—]+$/, '').trim();
      if (!txt) txt = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt.slice(0, 18);
    }
    if (el.classList.contains('sidebar')) return '记录列表';
    if (el.classList.contains('exp-panel')) return '操作栏';
    if (el.classList.contains('card') && el.classList.contains('bar')) return '日期栏';
    if (el.classList.contains('card') && el.classList.contains('board')) return '历史榜单';
    var fn = document.documentElement.getAttribute('data-fn-page');
    if (fn === 'trend') return '排名走势';
    if (fn === 'freq') return '高频统计';
    return '区块' + (idx + 1);
  }

  function renderControls(t) {
    var host = document.getElementById('setBlocks') || document.getElementById('stBlocks');
    if (!host) return;
    var theme = (t && typeof t === 'object') ? t : loadTheme();
    var boxes = (theme && theme.blockBoxes) || {};
    var blocks = visibleBlocks();
    var html = '<div class="fn-bk-tip">拖动区块<b>右缘</b>改宽、<b>下缘</b>改高、<b>右下角</b>同时改宽高；多列区块会自动重分占比，双击手柄可复位单个区块。</div>';
    if (blocks.length) {
      html += '<div class="fn-bk-list">';
      blocks.forEach(function (el, i) {
        var key = blockKeyOf(el);
        var label = blockLabel(el, i);
        var b = boxes[key];
        var dim = '默认';
        if (b) {
          if (b.w && b.h) dim = '宽 ' + b.w + 'px · 高 ' + b.h + 'px';
          else if (b.w) dim = '宽 ' + b.w + 'px';
          else if (b.h) dim = '高 ' + b.h + 'px';
        }
        html += '<div class="fn-bk-row"><span class="fn-bk-name" title="' + escHtml(label) + '">' + escHtml(label) + '</span>' +
          '<span class="fn-bk-dim">' + escHtml(dim) + '</span>' +
          (b ? '<button type="button" class="fn-bk-reset" data-fn-bk-reset="' + escHtml(key) + '">复位</button>' : '') +
          '</div>';
      });
      html += '</div>';
    }
    html += '<div class="st-row" style="margin-top:8px"><button class="st-btn" id="stBlockReset">重置本页区块</button></div>';
    host.innerHTML = html;
  }

  /* ---------- 应用 ---------- */
  function deactivate() {
    clearApplied();
    Object.keys(handles).forEach(function (k) { removeGroup(k); });
    if (layer) layer.style.display = 'none';
    if (outline) outline.style.display = 'none';
    if (tipEl) tipEl.style.display = 'none';
  }

  function apply(t) {
    active = true;
    clearApplied();
    lastPath = location.pathname;
    lastDesktop = isDesktop();
    var theme = (t && typeof t === 'object') ? t : loadTheme();
    if (isDesktop()) {
      var boxes = (theme && theme.blockBoxes) || {};
      var blocks = visibleBlocks();
      blocks.forEach(function (el) {
        var key = blockKeyOf(el);
        var b = boxes[key];
        if (b) applyBox(el, b);
      });
    }
    renderControls(theme);
    syncPositions();
  }

  function refresh() {
    if (!inited) return;
    var path = location.pathname;
    if (path !== lastPath) {
      if (hasBlockUi()) {
        active = true;
        apply(loadTheme());
      } else {
        if (active) { active = false; deactivate(); }
        lastPath = path;
      }
      return;
    }
    if (!active) {
      if (hasBlockUi()) {
        active = true;
        apply(loadTheme());
      }
      return;
    }
    var desk = isDesktop();
    if (desk !== lastDesktop) {
      apply(loadTheme());
      return;
    }
    if (desk) {
      var blocks = visibleBlocks();
      for (var i = 0; i < blocks.length; i++) {
        var k = blockKeyOf(blocks[i]);
        var hg = handles[k];
        if (!hg || hg.el !== blocks[i]) {
          apply(loadTheme());
          return;
        }
      }
      syncPositions();
    } else if (layer) {
      layer.style.display = 'none';
    }
  }

  function scheduleRefresh() {
    if (resizeTimer) return;
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      refresh();
    }, 80);
  }

  function schedulePosition() {
    if (posRaf || !active) return;
    posRaf = requestAnimationFrame(function () {
      posRaf = 0;
      if (active && isDesktop()) positionHandles();
    });
  }

  function scheduleApply() {
    if (!active || resizeTimer) return;
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      if (!dragState && active) apply(loadTheme());
    }, 140);
  }

  function bindGlobal() {
    window.addEventListener('resize', scheduleApply);
    window.addEventListener('scroll', schedulePosition, true);
    window.addEventListener('popstate', scheduleRefresh);
    window.addEventListener('hashchange', scheduleRefresh);
    document.addEventListener('visibilitychange', scheduleRefresh);
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-fn-bk-reset]') : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var key = btn.getAttribute('data-fn-bk-reset');
      if (key) resetKey(key);
    }, true);
    setInterval(refresh, 800);
    try {
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { scheduleRefresh(); });
        ro.observe(document.body);
      }
    } catch (e) {}
  }

  function init() {
    if (inited) return;
    inited = true;
    bindGlobal();
    if (hasBlockUi()) {
      active = true;
      apply(loadTheme());
    }
  }

  window.FuyaoBlockResize = {
    apply: apply,
    renderControls: renderControls,
    refresh: refresh,
    clearKey: resetKey,
    loadTheme: loadTheme
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    setTimeout(init, 0);
  }
})();