/* ============================================================
 * block-drag.js — 全站所有区块「分割线拖拽 · 比例布局」引擎（13.8.1 全量重写）
 *
 * 与旧版彻底切割：
 *   · 不再只认几个硬编码容器/区块 class，也不再要求容器必须是 grid/flex；
 *     递归扫描页面里所有可见的块级容器，只要是「纵向堆叠」或「横向分列」的
 *     2 个以上可见区块，就自动生成半透明分割线，拖一下按比例实时缩放。
 *   · 覆盖 24h / 排名 / 高频 / 连板 / 情绪 / 笔记 / 历史 全部页面，包含嵌套区块
 *     （外层页面区块、双列卡片、图表区、列表列、卡片内部多行……全部可调）。
 *   · 拖拽只改变相邻两份的占比，整组按 fr/flex 等比例重排；双击分割线复位该组；
 *     设置 → 外观 → 区块比例 可看当前页全部分割组并单独/全部复位。
 *   · 比例按页面+容器路径写入 localStorage['fuyao_dash_theme'].blockRatios，
 *     换分辨率保持同比例；手机端（<981px）自动恢复默认布局。
 * ============================================================ */
(function () {
  'use strict';
  if (window.FuyaoBlockResize) return;

  var KEY = 'fuyao_dash_theme';
  var MIN_DESKTOP = 981;
  var MIN_COL_PX = 160;
  var MIN_ROW_PX = 40;
  var MIN_ROW_PANE_PX = 58;
  var MAX_ROW_PANES = 8;
  var MAX_COL_PANES = 4;
  var MIN_COL_PANE_W = 100;
  var MIN_COL_PANE_H = 180;
  var EXCLUDE_SEL = [
    '#fnBar', '#fnSplitLayer', '.fn-split-tip', '.fn-split-handle',
    '.modal', '#setModal', '#stMask', '.fn-settings', '#themePop', '.theme-pop',
    '.drawer-mask', '.drawer-handle', '.toast', '.kw-pop', '.kline-modal',
    'script', 'style', 'link', 'meta', 'template', 'noscript',
    'footer', 'header', 'nav', 'br', 'hr',
    '#fnBar *, footer, header',
    '.hint', '.legend', '.mobile-only', '.empty-note', '.board-head', '.panel-head',
    '.note-list', '.doc-article', '.doc-view', '#ladder', '#curvePanel', '[data-fn-no-split]'
  ].join(',');

  var layer = null;
  var tipEl = null;
  var styleEl = null;
  var groups = [];
  var hostOrig = new WeakMap();
  var paneOrig = new WeakMap();
  var dragState = null;
  var raf = 0;
  var lastDesktop = null;
  var observer = null;
  var mutTimer = 0;
  var inited = false;
  var lastFontSize = null;
  var scrollBound = false;
  var resizeBound = false;

  function $(id) { return document.getElementById(id); }

  function pageKeyOf() {
    return (location.pathname || 'page').replace(/[^\w]/g, '_');
  }

  function isDesktop() {
    return (window.innerWidth || 0) >= MIN_DESKTOP;
  }

  function readTheme() {
    try {
      var t = JSON.parse(localStorage.getItem(KEY) || '{}');
      return t && typeof t === 'object' ? t : {};
    } catch (_) { return {}; }
  }

  function writeTheme(t) {
    try { localStorage.setItem(KEY, JSON.stringify(t || {})); } catch (_) {}
  }

  function emitChange() {
    try { window.dispatchEvent(new CustomEvent('fn-split-change')); } catch (_) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect || !el.getClientRects) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return true;
  }

  /* ---------- 原始样式保存 / 恢复 ---------- */
  function captureHostProp(host, prop) {
    var m = hostOrig.get(host);
    if (!m) { m = {}; hostOrig.set(host, m); }
    if (!(prop in m)) {
      m[prop] = { v: host.style.getPropertyValue(prop), p: host.style.getPropertyPriority(prop) };
    }
  }

  function restoreHostProp(host, prop) {
    var m = hostOrig.get(host);
    if (!m || !(prop in m)) { host.style.removeProperty(prop); return; }
    var o = m[prop];
    if (o.v) host.style.setProperty(prop, o.v, o.p);
    else host.style.removeProperty(prop);
  }

  var PANE_PROPS = ['flex', 'flex-grow', 'flex-shrink', 'flex-basis', 'min-height', 'min-width', 'overflow', 'height'];

  function capturePaneProp(pane, prop) {
    var m = paneOrig.get(pane);
    if (!m) { m = {}; paneOrig.set(pane, m); }
    if (!(prop in m)) {
      m[prop] = { v: pane.style.getPropertyValue(prop), p: pane.style.getPropertyPriority(prop) };
    }
  }

  function restorePaneProps(pane) {
    var m = paneOrig.get(pane);
    if (!m) return;
    Object.keys(m).forEach(function (prop) {
      var o = m[prop];
      if (o.v) pane.style.setProperty(prop, o.v, o.p);
      else pane.style.removeProperty(prop);
    });
  }

  /* ---------- 区块发现：递归扫描整页 ---------- */
  function isExcluded(el) {
    if (!el || !el.matches) return true;
    if (el.closest && el.closest('#fnSplitLayer,.fn-split-tip,.modal,#setModal,#stMask,.fn-settings,#themePop,.theme-pop,#snapshotPop')) return true;
    try { if (el.matches(EXCLUDE_SEL)) return true; } catch (_) {}
    return false;
  }

  function blockKids(host, hostRect, mode) {
    var out = [];
    var kids = host.children || [];
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (!el || el.nodeType !== 1) continue;
      if (isExcluded(el)) continue;
      if (!isVisible(el)) continue;
      var cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'absolute') continue;
      if (cs.display === 'inline' || cs.display === 'contents' || cs.display === 'table-row' || cs.display === 'table-cell') continue;
      var r = el.getBoundingClientRect();
      if (mode === 'rows') {
        if (r.height < MIN_ROW_PANE_PX && !el.hasAttribute('data-fn-split-pane')) continue;
        if (r.width < 120) continue;
        // 必须几乎占满容器宽度，才算纵向堆叠的「大块」
        if (hostRect.width >= 200 && r.width < hostRect.width * 0.55) continue;
      } else {
        if (r.width < 60 || r.height < 28) continue;
      }
      out.push(el);
    }
    return out;
  }

  function clusterValues(vals, tol) {
    var sorted = vals.slice().sort(function (a, b) { return a - b; });
    var out = [];
    sorted.forEach(function (v) {
      var last = out[out.length - 1];
      if (last && Math.abs(v - last.sum / last.n) <= tol) { last.sum += v; last.n += 1; }
      else out.push({ sum: v, n: 1 });
    });
    return out.map(function (o) { return o.sum / o.n; });
  }

  function labelOfHost(host) {
    if (host.matches('.shell')) return '页面区块';
    if (host.matches('.main')) return '操作区 ↔ 榜单区';
    if (host.matches('.layout,#notesLayout')) return '列表 ↔ 正文';
    if (host.matches('.cols')) return '双列区块';
    if (host.matches('.ladder-grid')) return '双列图卡';
    if (host.matches('.mkt')) return '指数卡片';
    if (host.matches('.hero')) return '情绪总览';
    if (host.matches('.promo-grid')) return '晋级图卡';
    if (host.matches('.panel,#chartWrap,#freqPanel,#trendControls')) {
      var id = host.id ? ('#' + host.id) : '';
      if (id === '#chartWrap') return '走势图';
      if (id === '#freqPanel') return '排行列表';
      if (id === '#trendControls') return '操作区';
      return '面板区块' + id;
    }
    if (host.matches('.wrap')) return '页面主体';
    if (host.matches('.board')) return '榜单';
    if (host.id) return '#' + host.id;
    var cls = String(host.className || '').trim().split(/\s+/).filter(function (x) { return x && x.indexOf('fn-split') < 0; })[0];
    return cls ? ('.' + cls) : '区块';
  }

  function analyzeHost(host) {
    if (host.matches('.row')) return null;
    var cs = getComputedStyle(host);
    var disp = cs.display;
    if (disp === 'inline' || disp === 'contents' || disp === 'table' || disp === 'table-row' || disp === 'table-cell') return null;
    if (cs.position === 'fixed' || cs.position === 'absolute') return null;
    var hr = host.getBoundingClientRect();
    if (hr.width < 300 || hr.height < 180) return null;

    // 1) 纵向：先按宽块看
    var rowKids = blockKids(host, hr, 'rows');
    var rowSegs = null;
    if (rowKids.length >= 2) {
      var rects = rowKids.map(function (p) { return p.getBoundingClientRect(); });
      var lefts = clusterValues(rects.map(function (r) { return r.left; }), 14);
      var rights = clusterValues(rects.map(function (r) { return r.right; }), 14);
      if (lefts.length === 1 && rights.length === 1) {
        var tops = clusterValues(rects.map(function (r) { return r.top; }), 8);
        if (tops.length >= 2) {
          var segs = rowKids.map(function (p, i) { return { start: rects[i].top, end: rects[i].bottom, panes: [p] }; });
          segs.sort(function (a, b) { return a.start - b.start; });
          // 过滤被完全包含/重叠的伪行
          segs = segs.filter(function (s, i) { return i === 0 || s.start >= segs[i - 1].start - 2; });
          if (segs.length >= 2) rowSegs = segs;
          if (rowSegs) {
            var totalH = hr.height;
            if (totalH < 240) rowSegs = null;
            // 重复条目（分时行/笔记行等）不是版面区块：一行超过 8 段不当作可调纵向区块
            if (rowSegs && rowSegs.length > MAX_ROW_PANES) rowSegs = null;
          }
        }
      }
    }

    // 2) 横向：按左边界聚列（支持多行网格，如 9 个指数卡、双列卡片、侧栏+主区）
    var colKids = blockKids(host, hr, 'cols');
    var colSegs = null;
    if (colKids.length >= 2) {
      var crects = colKids.map(function (p) { return p.getBoundingClientRect(); });
      var cleft = clusterValues(crects.map(function (r) { return r.left; }), 10);
      if (cleft.length >= 2) {
        var cols = cleft.map(function (x) { return { start: Infinity, end: -Infinity, panes: [] }; });
        crects.forEach(function (r, i) {
          var best = 0, bd = Infinity;
          cleft.forEach(function (x, j) { var d = Math.abs(r.left - x); if (d < bd) { bd = d; best = j; } });
          var seg = cols[best];
          seg.start = Math.min(seg.start, r.left);
          seg.end = Math.max(seg.end, r.right);
          seg.panes.push(colKids[i]);
        });
        cols = cols.filter(function (s) { return s.end - s.start >= 40; });
        cols.sort(function (a, b) { return a.start - b.start; });
        // 只要「大区块」：列数 2~4、每列都够宽够高（小卡片/KPI/指数卡/股票按钮条全部跳过）
        if (cols.length > MAX_COL_PANES) cols = [];
        else {
          var colBad = false;
          cols.forEach(function (s) {
            var w = s.end - s.start, top = Infinity, bottom = -Infinity;
            s.panes.forEach(function (p) {
              var r = p.getBoundingClientRect();
              if (r.top < top) top = r.top;
              if (r.bottom > bottom) bottom = r.bottom;
            });
            var hSpan = isFinite(top) ? bottom - top : 0;
            if (w < MIN_COL_PANE_W || hSpan < MIN_COL_PANE_H) colBad = true;
          });
          if (colBad) cols = [];
        }
        if (cols.length >= 2) colSegs = cols;
      }
    }

    // 网格多行多列（既有行又有列）：列宽可调即可，避免行列同时改把网格搞乱
    if (colSegs) {
      return { mode: 'cols', panes: colKids, segments: colSegs, label: labelOfHost(host), hostDisplay: disp };
    }
    if (rowSegs) {
      return { mode: 'rows', panes: rowKids, segments: rowSegs, label: labelOfHost(host), hostDisplay: disp };
    }
    return null;
  }

  function hostPathKey(host) {
    var parts = [];
    var el = host;
    var depth = 0;
    while (el && el !== document.body && depth < 4) {
      var cls = String(el.className || '').trim().split(/\s+/).filter(function (x) { return x && x !== 'fn-split-host' && x !== 'fn-split-pane'; })[0] || '';
      var tag = el.tagName.toLowerCase();
      var seg = tag + (el.id ? ('#' + el.id) : (cls ? ('.' + cls) : ''));
      if (!el.id) {
        var sib = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
        seg += ':' + sib;
      }
      parts.unshift(seg);
      el = el.parentElement;
      depth++;
    }
    return pageKeyOf() + '::' + parts.join('>');
  }

  function saveRatios(key, ratios) {
    if (!ratios || ratios.length < 2) return;
    var sum = ratios.reduce(function (a, b) { return a + b; }, 0) || 1;
    var norm = ratios.map(function (x) { return Math.round((x / sum) * 10000) / 10000; });
    var t = readTheme();
    if (!t.blockRatios || typeof t.blockRatios !== 'object') t.blockRatios = {};
    t.blockRatios[key] = norm;
    writeTheme(t);
  }

  function readSavedRatios(key, count) {
    var t = readTheme();
    var arr = t.blockRatios && t.blockRatios[key];
    if (!Array.isArray(arr) || arr.length !== count) return null;
    var sum = arr.reduce(function (a, b) { return a + (Number(b) > 0 ? Number(b) : 0); }, 0);
    if (!(sum > 0)) return null;
    return arr.map(function (x) { return Math.max(0.0001, Number(x) || 0.0001); });
  }

  /* ---------- 应用 / 复位比例 ---------- */
  function isGridHost(host) {
    var d = getComputedStyle(host).display;
    return d === 'grid' || d === 'inline-grid';
  }

  function applyRatios(g, ratios) {
    if (!ratios || ratios.length < 2) return;
    var sum = ratios.reduce(function (a, b) { return a + b; }, 0) || 1;
    if (g.mode === 'cols') {
      if (isGridHost(g.host)) {
        captureHostProp(g.host, 'grid-template-columns');
        g.host.style.setProperty('grid-template-columns', ratios.map(function (r) {
          return (Math.max(0.0001, r / sum) * 1000).toFixed(3) + 'fr';
        }).join(' '), 'important');
        // 网格项默认 min-width:auto，内容会把轨道撑住导致只能放大不能缩小
        g.segments.forEach(function (seg) {
          seg.panes.forEach(function (p) {
            capturePaneProp(p, 'min-width');
            p.style.setProperty('min-width', '0', 'important');
          });
        });
      } else {
        // flex 横向：每个分段的子块等比例分配
        g.segments.forEach(function (seg, i) {
          var r = Math.max(0.0001, (ratios[i] || 0.0001) / sum);
          seg.panes.forEach(function (p) {
            capturePaneProp(p, 'flex'); capturePaneProp(p, 'min-width');
            p.style.setProperty('flex', (r * 1000).toFixed(3) + ' 1 0%', 'important');
            p.style.setProperty('min-width', '0', 'important');
          });
        });
      }
    } else {
      // 纵向：把容器临时变为 flex column 并固定总高度（原自然高度），各块按比例吃高度、内部滚动
      captureHostProp(g.host, 'display');
      captureHostProp(g.host, 'flex-direction');
      captureHostProp(g.host, 'height');
      captureHostProp(g.host, 'min-height');
      captureHostProp(g.host, 'overflow');
      if (!g._lockedH || g.host.style.getPropertyValue('height') !== g._lockedH) {
        var h = g.host.getBoundingClientRect().height;
        if (h > 40) {
          g._lockedH = (Math.round(h * 100) / 100) + 'px';
          g.host.style.setProperty('height', g._lockedH, 'important');
        }
      }
      g.host.style.setProperty('display', 'flex', 'important');
      g.host.style.setProperty('flex-direction', 'column', 'important');
      g.host.style.setProperty('min-height', '0', 'important');
      g.panes.forEach(function (pane, i) {
        var r = Math.max(0.0001, (ratios[i] || 0.0001) / sum);
        capturePaneProp(pane, 'flex'); capturePaneProp(pane, 'min-height');
        capturePaneProp(pane, 'overflow'); capturePaneProp(pane, 'height');
        pane.style.setProperty('flex', (r * 1000).toFixed(3) + ' 1 0%', 'important');
        pane.style.setProperty('min-height', '0', 'important');
        pane.style.setProperty('overflow', 'auto', 'important');
        pane.style.removeProperty('height');
        pane.setAttribute('data-fn-split-pane', '1');
      });
    }
    g.liveRatios = ratios.map(function (r) { return r / sum; });
  }

  function resetGroupStyles(g) {
    if (!g) return;
    if (g.mode === 'cols') {
      if (isGridHost(g.host)) {
        restoreHostProp(g.host, 'grid-template-columns');
        g.segments.forEach(function (seg) { seg.panes.forEach(restorePaneProps); });
      } else g.segments.forEach(function (seg) { seg.panes.forEach(restorePaneProps); });
    } else {
      restoreHostProp(g.host, 'display');
      restoreHostProp(g.host, 'flex-direction');
      restoreHostProp(g.host, 'height');
      restoreHostProp(g.host, 'min-height');
      restoreHostProp(g.host, 'overflow');
      g.panes.forEach(function (p) {
        restorePaneProps(p);
        p.removeAttribute('data-fn-split-pane');
      });
    }
    g.liveRatios = null;
    g._lockedH = null;
    g.segments = [];
    g.panes = [];
  }

  function clearLayer() {
    if (layer) layer.innerHTML = '';
    if (tipEl) tipEl.style.display = 'none';
  }

  function ensureLayer() {
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'fnSplitCss';
      styleEl.textContent = [
        '#fnSplitLayer{position:fixed;inset:0;z-index:99990;pointer-events:none}',
        '.fn-split-handle{position:fixed;pointer-events:auto;z-index:2;border-radius:0;background:transparent!important;touch-action:none;box-shadow:none!important;outline:none!important;border:none!important}',
        '.fn-split-handle::after,.fn-split-handle::before{display:none!important;content:none!important}',
        '.fn-split-handle:hover,.fn-split-handle:active,.fn-split-handle.dragging{background:transparent!important;box-shadow:none!important;outline:none!important}',
        '.fn-split-tip{position:fixed;z-index:100001;display:none;pointer-events:none;padding:4px 9px;border-radius:7px;font:600 11px/1.2 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#fff;background:rgba(17,24,39,.9);box-shadow:0 4px 16px rgba(0,0,0,.25);white-space:nowrap}',
        'body.fn-splitting{cursor:col-resize!important;user-select:none!important}',
        'body.fn-splitting.fn-splitting-row{cursor:row-resize!important}',
        '.fn-split-ctrl{display:flex;flex-direction:column;gap:10px}',
        '.fn-split-ctrl-desc{font-size:11.5px;line-height:1.65;color:var(--dim,#8a9099)}',
        '.fn-split-ctrl-list{display:flex;flex-direction:column;gap:2px}',
        '.fn-split-ctrl-row{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px dashed var(--st-line,rgba(0,0,0,.08));font-size:12px}',
        '.fn-split-ctrl-row:last-child{border-bottom:none}',
        '.fn-split-ctrl-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#374151}',
        '.fn-split-ctrl-row b{font-variant-numeric:tabular-nums;font-weight:600;flex:0 0 auto;color:#111827}',
        '.fn-split-ctrl-row button{padding:4px 10px!important;font-size:11px!important;flex:0 0 auto}'
      ].join('\n');
      document.head.appendChild(styleEl);
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'fnSplitLayer';
      document.body.appendChild(layer);
    }
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'fn-split-tip';
      document.body.appendChild(tipEl);
    }
  }

  function measureGroup(g) {
    if (!g.host || !g.host.isConnected) return null;
    var hr = g.host.getBoundingClientRect();
    if (hr.width < 2 || hr.height < 2) return null;
    var starts = [], ends = [];
    if (g.mode === 'cols') {
      // 用当前 DOM 几何重新取各列边界（拖动/滚动后仍准确）
      g.segments.forEach(function (seg, i) {
        var colPanes = seg.panes.filter(function (p) { return p.isConnected; });
        if (!colPanes.length) { starts.push(seg.start); ends.push(seg.end); return; }
        var l = Infinity, r = -Infinity;
        colPanes.forEach(function (p) { var b = p.getBoundingClientRect(); l = Math.min(l, b.left); r = Math.max(r, b.right); });
        if (!isFinite(l)) { l = seg.start; r = seg.end; }
        starts.push(l); ends.push(r);
      });
    } else {
      g.panes.forEach(function (p) {
        if (!p.isConnected) return;
        var b = p.getBoundingClientRect();
        starts.push(b.top); ends.push(b.bottom);
      });
    }
    if (starts.length < 2 || ends.length < 2) return null;
    var gaps = [];
    for (var i = 0; i < starts.length - 1; i++) gaps.push(Math.max(0, starts[i + 1] - ends[i]));
    var sizes = starts.map(function (s, i) { return Math.max(1, ends[i] - s); });
    return {
      hostRect: hr, starts: starts, ends: ends, gaps: gaps, sizes: sizes,
      total: sizes.reduce(function (a, b) { return a + b; }, 0),
      minPane: g.mode === 'cols' ? MIN_COL_PX : MIN_ROW_PX
    };
  }

  function renderHandles() {
    ensureLayer();
    clearLayer();
    if (!isDesktop() || !groups.length) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    groups.forEach(function (g) {
      if (!g.host || !g.host.isConnected) return;
      var m = measureGroup(g);
      if (!m) return;
      g._metrics = m;
      var hr = m.hostRect;
      if (g.mode === 'cols') {
        for (var i = 0; i < m.starts.length - 1; i++) {
          var bx = (m.ends[i] + m.starts[i + 1]) / 2;
          if (bx < -10 || bx > vw + 10) continue;
          var y1 = Math.max(hr.top + 2, 0), y2 = Math.min(hr.bottom - 2, vh);
          if (y2 - y1 < 24) continue;
          var h = document.createElement('div');
          h.className = 'fn-split-handle fn-col';
          h.style.left = (bx - 6) + 'px';
          h.style.top = y1 + 'px';
          h.style.width = '12px';
          h.style.height = (y2 - y1) + 'px';
          h.style.cursor = 'col-resize';
          h.title = '拖动调整左右比例 · 双击复位';
          bindHandle(h, g, i, 'cols');
          layer.appendChild(h);
        }
      } else {
        for (var j = 0; j < m.starts.length - 1; j++) {
          var by = (m.ends[j] + m.starts[j + 1]) / 2;
          if (by < -10 || by > vh + 10) continue;
          var x1 = Math.max(hr.left + 2, 0), x2 = Math.min(hr.right - 2, vw);
          if (x2 - x1 < 80) continue;
          var h2 = document.createElement('div');
          h2.className = 'fn-split-handle fn-row';
          h2.style.left = x1 + 'px';
          h2.style.top = (by - 6) + 'px';
          h2.style.width = (x2 - x1) + 'px';
          h2.style.height = '12px';
          h2.style.cursor = 'row-resize';
          h2.title = '拖动调整上下比例 · 双击复位';
          bindHandle(h2, g, j, 'rows');
          layer.appendChild(h2);
        }
      }
    });
  }

  function formatRatioLabel(g, ratios) {
    if (!ratios || !ratios.length) return '';
    var sum = ratios.reduce(function (a, b) { return a + b; }, 0) || 1;
    var pct = ratios.map(function (r) { return Math.round((r / sum) * 100); });
    var diff = 100 - pct.reduce(function (a, b) { return a + b; }, 0);
    if (pct.length) pct[pct.length - 1] += diff;
    return (g.mode === 'rows' ? '高度 ' : '宽度 ') + pct.join('% / ') + '%';
  }

  function renderControls(theme) {
    var host = $('setBlocks') || $('stBlocks');
    if (!host) return;
    if (isDesktop() && !groups.length) { buildGroups(); if (!groups.length) { try { buildGroups(); } catch (_) {} } }
    var t = theme || readTheme();
    if (!groups.length) {
      host.innerHTML = '<div class="fn-split-ctrl"><div class="fn-split-ctrl-desc">当前页暂未发现可分割区块（桌面端宽屏生效；手机端自动使用默认布局）。</div></div>';
      return;
    }
    var rows = groups.map(function (g) {
      var live = g.liveRatios;
      if (!live && g._metrics) live = g._metrics.sizes;
      return '<div class="fn-split-ctrl-row" data-fn-split-key="' + esc(g.key) + '">' +
        '<span class="fn-split-ctrl-name">' + esc(g.label) + ' · ' + g.segments.length + (g.mode === 'cols' ? '列' : '行') + '</span>' +
        '<b>' + (live ? esc(formatRatioLabel(g, live)) : '默认') + '</b>' +
        '<button type="button" class="ghost" data-fn-split-reset="' + esc(g.key) + '">复位</button></div>';
    }).join('');
    host.innerHTML = '<div class="fn-split-ctrl">' +
      '<div class="fn-split-ctrl-desc">页面里的大区块之间可直接拖动调整比例（鼠标移到区块分隔处，光标变成调整箭头即可拖动，不显示分割线）；双击分隔处复位该组；比例按百分比保存，换分辨率保持同比例。</div>' +
      '<div class="fn-split-ctrl-list">' + rows + '</div>' +
      '<div><button type="button" class="ghost" data-fn-split-reset-all="1">本页全部复位</button></div>' +
      '</div>';
  }

  function updateControlValues() {
    var host = $('setBlocks') || $('stBlocks');
    if (!host) return;
    var rows = host.querySelectorAll('[data-fn-split-key]');
    Array.prototype.forEach.call(rows, function (row) {
      var key = row.getAttribute('data-fn-split-key');
      var g = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].key === key) { g = groups[i]; break; }
      if (!g) return;
      var live = g.liveRatios;
      if (!live && g._metrics) live = g._metrics.sizes;
      var b = row.querySelector('b');
      if (b) b.textContent = live ? formatRatioLabel(g, live) : '默认';
    });
  }

  /* ---------- 拖拽 ---------- */
  function bindHandle(el, g, boundaryIndex, mode) {
    el.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      startDrag(el, g, boundaryIndex, mode, ev);
    });
    el.addEventListener('dblclick', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      resetOneGroup(g.key);
    });
  }

  function startDrag(handleEl, g, bi, mode, ev) {
    if (dragState) return;
    var m = measureGroup(g);
    if (!m || m.sizes.length < 2) return;
    // 每次拖动统一按当前几何重新分配（不依赖旧存档）
    var total = m.total;
    // 下限不能大于当前任意一块的初始尺寸，否则一按下就会反向弹大（操作区默认 62px < 旧下限 90px）
    var minPane = Math.min(m.minPane, Math.max(30, total * 0.28), m.sizes[bi], m.sizes[bi + 1]);
    dragState = {
      g: g, bi: bi, mode: mode, handle: handleEl,
      startPos: mode === 'cols' ? m.starts[0] : m.starts[0],
      starts: m.starts.slice(), sizes: m.sizes.slice(), gaps: m.gaps.slice(),
      total: total, minPane: minPane, baseRatios: m.sizes.map(function (x) { return x / total; })
    };
    handleEl.classList.add('dragging');
    document.body.classList.add('fn-splitting');
    if (mode === 'rows') document.body.classList.add('fn-splitting-row');
    if (tipEl) tipEl.style.display = 'block';
    try { handleEl.setPointerCapture(ev.pointerId); } catch (_) {}
    handleEl.addEventListener('pointermove', onDragMove);
    handleEl.addEventListener('pointerup', onDragEnd);
    handleEl.addEventListener('pointercancel', onDragEnd);
    updateDrag(ev.clientX, ev.clientY, true);
    updateControlValues();
  }

  function sumArr(arr, end) {
    var s = 0;
    for (var i = 0; i < end; i++) s += arr[i] || 0;
    return s;
  }

  function updateDrag(clientX, clientY, silent) {
    var d = dragState;
    if (!d) return;
    var g = d.g;
    var sizes = d.sizes;
    var pairSum = sizes[d.bi] + sizes[d.bi + 1];
    var pointer = d.mode === 'cols' ? clientX : clientY;
    var gapsBefore = sumArr(d.gaps, d.bi);
    var halfGap = (d.gaps[d.bi] || 0) / 2;
    var cumulative = pointer - d.startPos - gapsBefore - halfGap;
    var newFirst = cumulative - sumArr(sizes, d.bi);
    if (!isFinite(newFirst)) return;
    newFirst = Math.max(d.minPane, Math.min(pairSum - d.minPane, newFirst));
    sizes[d.bi] = newFirst;
    sizes[d.bi + 1] = pairSum - newFirst;
    var total = sizes.reduce(function (a, b) { return a + b; }, 0) || 1;
    var ratios = sizes.map(function (x) { return x / total; });
    // 关键：拖动第一下就把当前自然布局锁成比例，然后按当前组尺寸重排
    g._saved = null;
    applyRatios(g, ratios);
    var m = measureGroup(g);
    if (m) g._metrics = m;
    if (tipEl) {
      tipEl.textContent = formatRatioLabel(g, ratios);
      var tx = clientX + 14, ty = clientY + 14;
      tipEl.style.left = Math.min(window.innerWidth - 150, tx) + 'px';
      tipEl.style.top = Math.min(window.innerHeight - 36, ty) + 'px';
    }
    if (!silent) updateControlValues();
    renderHandlesDuringDrag();
  }

  function renderHandlesDuringDrag() {
    if (!dragState) return;
    // 拖动中不重建分组，只刷新分割线位置，避免把正在拖的 handle 删掉
    var g = dragState.g;
    if (!g || !g.host) return;
    var m = measureGroup(g);
    if (m) g._metrics = m;
    // 简单处理：把当前 handle 移动到新的边界
    if (dragState.mode === 'cols') {
      var idx = dragState.bi;
      var bx = (m.ends[idx] + m.starts[idx + 1]) / 2;
      dragState.handle.style.left = (bx - 6) + 'px';
    } else {
      var j = dragState.bi;
      var by = (m.ends[j] + m.starts[j + 1]) / 2;
      dragState.handle.style.top = (by - 6) + 'px';
    }
  }

  function onDragMove(ev) {
    if (!dragState) return;
    ev.preventDefault();
    updateDrag(ev.clientX, ev.clientY, false);
  }

  function onDragEnd() {
    var d = dragState;
    if (!d) return;
    dragState = null;
    var handle = d.handle;
    handle.classList.remove('dragging');
    handle.removeEventListener('pointermove', onDragMove);
    handle.removeEventListener('pointerup', onDragEnd);
    handle.removeEventListener('pointercancel', onDragEnd);
    document.body.classList.remove('fn-splitting', 'fn-splitting-row');
    if (tipEl) tipEl.style.display = 'none';
    var total = d.sizes.reduce(function (a, b) { return a + b; }, 0) || 1;
    saveRatios(d.g.key, d.sizes.map(function (x) { return x / total; }));
    emitChange();
    // 拖动过程中分组结构没变，重绘分割线坐标即可
    scheduleLayout();
  }

  function resetOneGroup(key) {
    var t = readTheme();
    if (t.blockRatios) {
      Object.keys(t.blockRatios).forEach(function (k) { if (k === key) delete t.blockRatios[k]; });
      writeTheme(t);
    }
    // 找到当前组并恢复原始样式；随后重新扫描（容器可能恢复自然高度）
    var hit = null;
    groups.forEach(function (g) { if (g.key === key) hit = g; });
    if (hit) {
      resetGroupStyles(hit);
    }
    groups = [];
    emitChange();
    scheduleLayout();
    renderControls(t);
  }

  function resetPageAll() {
    var t = readTheme();
    var pk = pageKeyOf() + '::';
    if (t.blockRatios) {
      Object.keys(t.blockRatios).forEach(function (k) { if (k.indexOf(pk) === 0) delete t.blockRatios[k]; });
      writeTheme(t);
    }
    // 恢复所有已应用过的 host/pane 原始样式
    groups.forEach(function (g) { resetGroupStyles(g); });
    hostOrig = new WeakMap();
    paneOrig = new WeakMap();
    groups = [];
    dragState = null;
    document.body.classList.remove('fn-splitting', 'fn-splitting-row');
    emitChange();
    scheduleLayout();
    renderControls(t);
  }

  /* 在窗口尺寸变化时释放旧锁定高度，重新按自然布局测量后再套用已存比例 */
  function releaseRowLocks() {
    groups.forEach(function (g) {
      if (g.mode === 'rows') {
        restoreHostProp(g.host, 'display');
        restoreHostProp(g.host, 'flex-direction');
        restoreHostProp(g.host, 'height');
        restoreHostProp(g.host, 'min-height');
        restoreHostProp(g.host, 'overflow');
        g.panes.forEach(function (p) {
          restorePaneProps(p);
          p.removeAttribute('data-fn-split-pane');
        });
        g._lockedH = null;
        g.liveRatios = null;
      }
    });
    groups = [];
  }

  function collectHosts(root, out) {
    var kids = root.children || [];
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (!el || el.nodeType !== 1) continue;
      if (isExcluded(el)) continue;
      if (!isVisible(el)) continue;
      // 文本/内联小元素不继续当宿主扫描，提升性能
      var cs = getComputedStyle(el);
      if (cs.display === 'inline' || cs.display === 'contents') continue;
      out.push(el);
      if (el.children && el.children.length && !el.matches('table,thead,tbody,tfoot,tr,svg,select,textarea,.rec-item,.note-item')) {
        collectHosts(el, out);
      }
    }
  }

  function buildGroups() {
    if (dragState) return;
    if (!isDesktop()) {
      groups.forEach(function (g) { resetGroupStyles(g); });
      groups = [];
      clearLayer();
      return;
    }
    var candidates = [];
    collectHosts(document.body, candidates);
    var next = [];
    var seenHosts = {};
    candidates.forEach(function (host) {
      if (seenHosts[hostKeyOf(host)]) return;
      var info = analyzeHost(host);
      if (!info) return;
      var key = hostPathKey(host);
      if (seenHosts[key]) key += '#' + next.length;
      seenHosts[key] = 1;
      var g = {
        key: key, host: host, mode: info.mode,
        panes: info.panes, segments: info.segments,
        label: info.label, hostDisplay: info.hostDisplay
      };
      var saved = readSavedRatios(key, info.segments.length);
      if (saved) {
        g._saved = saved;
        applyRatios(g, saved);
      }
      next.push(g);
    });
    // 原来有、现在消失的宿主：不动它也无需恢复（容器可能跨页 gone）
    groups = next;
    renderHandles();
    updateControlValues();
    var ctrlHost = $('setBlocks') || $('stBlocks');
    if (ctrlHost && !ctrlHost.querySelector('.fn-split-ctrl')) {
      try { renderControls(readTheme()); } catch (_) {}
    }
  }

  function hostKeyOf(host) { return hostPathKey(host); }

  function scheduleLayout() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      try { buildGroups(); } catch (e) { /* 页面切换瞬间节点消失等忽略 */ }
    });
  }

  function bindGlobalEvents() {
    if (inited) return;
    inited = true;
    window.addEventListener('resize', function () {
      var d = isDesktop();
      releaseRowLocks();
      if (d !== lastDesktop) {
        lastDesktop = d;
        if (!d) { dragState = null; document.body.classList.remove('fn-splitting', 'fn-splitting-row'); }
      }
      scheduleLayout();
    });
    window.addEventListener('scroll', function () { scheduleLayout(); }, true);
    window.addEventListener('fn:pageshow', function () { releaseRowLocks(); scheduleLayout(); });
    window.addEventListener('storage', function (e) { if (e && e.key === KEY) { releaseRowLocks(); scheduleLayout(); } });
    window.addEventListener('fn-split-change', function () { updateControlValues(); });
    document.addEventListener('click', function (e) {
      var all = e.target && e.target.closest ? e.target.closest('[data-fn-split-reset-all]') : null;
      if (all) { e.preventDefault(); resetPageAll(); return; }
      var one = e.target && e.target.closest ? e.target.closest('[data-fn-split-reset]') : null;
      if (one) { e.preventDefault(); resetOneGroup(one.getAttribute('data-fn-split-reset')); }
    });
    try {
      observer = new MutationObserver(function (muts) {
        if (dragState) return;
        var relevant = false;
        for (var i = 0; i < muts.length; i++) {
          var t = muts[i].target;
          if (t && t.closest && t.closest('#fnSplitLayer,.fn-split-tip')) continue;
          if (t === layer || t === tipEl) continue;
          relevant = true; break;
        }
        if (!relevant) return;
        clearTimeout(mutTimer);
        mutTimer = setTimeout(function () { scheduleLayout(); }, 160);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    setTimeout(scheduleLayout, 300);
    setTimeout(scheduleLayout, 1100);
  }

  function apply(theme) {
    bindGlobalEvents();
    // 字号变化会改变自然高度，先释放旧高度锁再按新字号重测（否则存档比例会把内容挤进旧高度）
    var fs = theme && theme.fontSize != null ? Number(theme.fontSize) : null;
    if (fs == null) { var tt = readTheme(); fs = tt.fontSize != null ? Number(tt.fontSize) : 1; }
    if (!isFinite(fs) || !(fs > 0)) fs = 1;
    if (lastFontSize != null && fs !== lastFontSize) releaseRowLocks();
    lastFontSize = fs;
    var d = isDesktop();
    if (lastDesktop != null && d !== lastDesktop) releaseRowLocks();
    lastDesktop = d;
    if (!d) {
      groups.forEach(function (g) { resetGroupStyles(g); });
      groups = [];
      clearLayer();
      return;
    }
    scheduleLayout();
  }

  window.FuyaoBlockResize = {
    apply: apply,
    renderControls: renderControls,
    resetPage: resetPageAll,
    getGroups: function () { return groups.slice(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { bindGlobalEvents(); if (document.body) scheduleLayout(); });
  } else {
    bindGlobalEvents();
    scheduleLayout();
  }
})();