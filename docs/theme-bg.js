/* ============================================================
 * theme-bg.js — 全站唯一「背景与壁纸」引擎
 * 职责：
 *   1. 读取/保存 fuyao_dash_theme 里的背景字段（保留其它设置字段）
 *   2. 用 --fg-bg / --fg-bg-image 写入 <html>，由本文件注入的 CSS 统一渲染
 *   3. 提供 FuyaoBg.mount(容器) 生成统一的背景/壁纸设置界面
 *   4. 负责明暗判定 body.on-light 与 fuyao-bg-change 事件
 * 约定：其它脚本/页面不再自行写 body 背景、不再写死背景色 !important
 * ============================================================ */
(function () {
  'use strict';
  if (window.FuyaoBg) return;

  var KEY = 'fuyao_dash_theme';
  var DEFAULT_GRADIENT = 'linear-gradient(135deg,#ffecd2 0%,#fcb69f 100%)';
  var PURE_PRESETS = ['#16213e', '#0d1117', '#1b2838', '#e8eef5', '#f4efe6', '#ffffff'];
  var GRAD_PRESETS = [
    DEFAULT_GRADIENT,
    'linear-gradient(135deg,#0f2027 0%,#203a43 50%,#2c5364 100%)',
    'linear-gradient(135deg,#f5f7fa 0%,#c3cfe2 100%)',
    'linear-gradient(135deg,#141e30 0%,#243b55 100%)'
  ];
  var state = null;
  var mounts = [];
  var saveTimer = null;
  var dirty = false;

  /* ---------- 颜色工具 ---------- */
  function normHex(v, fallback) {
    var s = String(v || '').trim();
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    return fallback;
  }
  function hexLum(hex) {
    var h = normHex(hex, '');
    if (!h) return 0.05;
    function ch(i) { return parseInt(h.substr(i, 2), 16) / 255; }
    function f(v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(ch(1)) + 0.7152 * f(ch(3)) + 0.0722 * f(ch(5));
  }
  function gradientColors(g) {
    var m = String(g || '').match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/gi) || [];
    return m.map(function (x) { return normHex(x, '#000000'); });
  }
  function gradientLum(g) {
    var cs = gradientColors(g);
    if (!cs.length) return 0.05;
    return cs.reduce(function (s, c) { return s + hexLum(c); }, 0) / cs.length;
  }
  function gradientPair(g) {
    var cs = gradientColors(g);
    if (!cs.length) return ['#ffecd2', '#fcb69f'];
    if (cs.length === 1) return [cs[0], cs[0]];
    return [cs[0], cs[cs.length - 1]];
  }

  /* ---------- 读数 / 规范化 ---------- */
  function readRaw() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) { return {}; }
  }
  function normalize(raw) {
    raw = raw || {};
    var type = raw.bgType;
    if (['default', 'pure', 'gradient', 'image'].indexOf(type) < 0) type = 'default';
    var pureColor = normHex(raw.pureColor, '#16213e');
    var gradient = (typeof raw.gradient === 'string' && /gradient\(/i.test(raw.gradient)) ? raw.gradient : DEFAULT_GRADIENT;
    var opacity = Number(raw.opacity);
    if (!isFinite(opacity)) opacity = 0.7;
    opacity = Math.max(0, Math.min(1, opacity));
    var img = (typeof raw.imageDataUrl === 'string' && /^data:image\//i.test(raw.imageDataUrl)) ? raw.imageDataUrl : '';
    var imgLum = Number(raw._imgLum);
    if (!isFinite(imgLum)) imgLum = 0.5;
    var out = {};
    for (var k in raw) out[k] = raw[k];
    out.bgType = type;
    out.pureColor = pureColor;
    out.gradient = gradient;
    out.opacity = opacity;
    out.imageDataUrl = img;
    out._imgLum = imgLum;
    return out;
  }
  function saveRaw(raw) {
    raw._mt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(raw)); return true; } catch (e) { return false; }
  }
  function current() {
    if (!state) state = normalize(readRaw());
    return state;
  }
  function effectiveType(st) {
    var t = st && st.bgType || 'default';
    if (t === 'image' && !(st && st.imageDataUrl)) return 'default';
    return t;
  }
  function computeLight(st, eff) {
    /* 浅底/浅色卡片写死的页面在 <html data-fg-light="1"> 自己声明，不依赖会被 SPA 改写的 data-fn-page */
    if (document.documentElement.getAttribute('data-fg-light') === '1') return true;
    if (eff === 'default') return true;
    if (eff === 'pure') return hexLum(st.pureColor) > 0.42;
    if (eff === 'gradient') return gradientLum(st.gradient) > 0.42;
    if (eff === 'image') {
      /* 壁纸按「遮罩后的有效亮度」判断：opacity 字段表示遮罩浓度（越大越暗） */
      var dim = st.opacity != null ? st.opacity : 0.7;
      return (st._imgLum != null ? st._imgLum : 0.5) * (1 - dim) > 0.58;
    }
    return true;
  }
  function buildVisual(st) {
    var eff = effectiveType(st);
    var bg = '#f7ded0';
    var img = DEFAULT_GRADIENT;
    if (eff === 'pure') { bg = st.pureColor; img = 'none'; }
    else if (eff === 'gradient') { bg = '#0b1220'; img = st.gradient; }
    else if (eff === 'image') {
      bg = '#0b1220';
      var dim = Math.max(0, Math.min(1, st.opacity != null ? st.opacity : 0.7));
      var overlay = 'rgba(0,0,0,' + dim.toFixed(3) + ')';
      img = 'linear-gradient(' + overlay + ',' + overlay + '), url("' + st.imageDataUrl + '")';
    }
    return { eff: eff, bg: bg, img: img, light: computeLight(st, eff) };
  }

  /* ---------- 注入背景渲染 CSS（唯一视觉出口） ---------- */
  function ensureCss() {
    if (document.getElementById('fgBgCss')) return;
    var st = document.createElement('style');
    st.id = 'fgBgCss';
    st.textContent = [
      'html body{background-color:var(--fg-bg,#f7ded0)!important;',
      'background-image:var(--fg-bg-image,linear-gradient(135deg,#ffecd2 0%,#fcb69f 100%))!important;',
      'background-size:cover!important;background-position:center!important;',
      'background-attachment:fixed!important;background-repeat:no-repeat!important}',
      '@media(max-width:760px){html body{background-attachment:scroll!important}}',
      /* 旧页面的 overlay 伪元素不再承担遮罩，遮罩已合并进 --fg-bg-image 的第一层 */
      'html body::before{background:transparent!important}',
      /* 壁纸底上的深色页：面板加一层不透明度，避免照片细节干扰表格阅读 */
      'html[data-fn-page="freq"][data-fg-bg="image"] body:not(.on-light) .panel,',
      'html[data-fn-page="trend"][data-fg-bg="image"] body:not(.on-light) .panel{',
      'background:rgba(10,17,30,.74)!important;border-color:rgba(255,255,255,.08)!important;backdrop-filter:blur(3px)}'
    ].join('');
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 应用主题 ---------- */
  function applyBodyClasses(st, light) {
    if (!document.body) return;
    var eff = effectiveType(st);
    document.body.classList.toggle('on-light', !!light);
    document.body.classList.toggle('bg-default', eff === 'default');
    document.body.classList.toggle('bg-image', eff === 'image');
  }
  function dispatchChange(st, light) {
    try {
      window.dispatchEvent(new CustomEvent('fuyao-bg-change', { detail: { state: st, light: !!light } }));
    } catch (e) {}
  }
  function apply() {
    var st = current();
    var v = buildVisual(st);
    var root = document.documentElement;
    root.style.setProperty('--fg-bg', v.bg);
    root.style.setProperty('--fg-bg-image', v.img);
    root.style.backgroundColor = v.bg;
    root.setAttribute('data-fg-bg', v.eff);
    applyBodyClasses(st, v.light);
    window.FuyaoBg._light = !!v.light;
    window.FuyaoBg._eff = v.eff;
    return v;
  }
  function refreshUI() {
    for (var i = mounts.length - 1; i >= 0; i--) {
      var m = mounts[i];
      if (!m.root || !m.root.isConnected) { if (m.root && !m.root.isConnected) mounts.splice(i, 1); continue; }
      try { m.update(); } catch (e) {}
    }
  }
  function notify() {
    var st = current();
    var v = buildVisual(st);
    applyBodyClasses(st, v.light);
    window.FuyaoBg._light = !!v.light;
    window.FuyaoBg._eff = v.eff;
    refreshUI();
    dispatchChange(st, v.light);
  }

  /* ---------- 写入 ---------- */
  function persistState() {
    if (!state) return true;
    var raw = readRaw();
    for (var k in state) {
      if (k === '_mt') continue;
      raw[k] = state[k];
    }
    var ok = saveRaw(raw);
    if (ok) state = normalize(raw);
    return ok;
  }
  function flushSave() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!dirty) return true;
    dirty = false;
    return persistState();
  }
  function set(patch, opts) {
    opts = opts || {};
    var st = current();
    for (var k in patch) st[k] = patch[k];
    if (st.bgType) st.bgType = normalize(st).bgType;
    if (patch.pureColor) st.pureColor = normHex(patch.pureColor, '#16213e');
    if (patch.opacity != null) {
      var op = Number(patch.opacity);
      st.opacity = Math.max(0, Math.min(1, isFinite(op) ? op : 0.7));
    }
    state = normalize(st);
    var v = apply();
    if (opts.live) {
      dirty = true;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveTimer = null; flushSave(); }, 180);
      refreshUI();
      dispatchChange(current(), v.light);
      return { ok: true, pending: true };
    }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    dirty = false;
    var ok = persistState();
    refreshUI();
    dispatchChange(current(), v.light);
    return { ok: ok };
  }

  /* ---------- 壁纸压缩与保存 ---------- */
  function sampleLum(img) {
    try {
      var c = document.createElement('canvas'); c.width = 1; c.height = 1;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, 1, 1);
      var px = x.getImageData(0, 0, 1, 1).data;
      return (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 255;
    } catch (e) { return 0.5; }
  }
  function encode(img, maxDim, quality) {
    var nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    var w = nw, h = nh;
    if (!w || !h) return '';
    if (w > maxDim || h > maxDim) { var r = Math.min(maxDim / w, maxDim / h); w = Math.max(1, Math.round(w * r)); h = Math.max(1, Math.round(h * r)); }
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.fillStyle = '#0b1220'; x.fillRect(0, 0, w, h);
    x.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', quality);
  }
  function saveWallpaperFile(file, cb) {
    cb = cb || function () {};
    if (!file) return cb('未选择图片');
    if (!/^image\//i.test(file.type || '')) return cb('请选择图片文件（JPG / PNG / WebP）');
    var reader = new FileReader();
    reader.onerror = function () { cb('读取图片失败，请重试'); };
    reader.onload = function (ev) {
      var img = new Image();
      img.onerror = function () { cb('无法读取这张图片，请换 JPG / PNG / WebP 格式'); };
      img.onload = function () {
        var attempts = [
          [1920, 0.82], [1920, 0.70], [1600, 0.62], [1280, 0.52], [1024, 0.45]
        ];
        var i = 0, lum = sampleLum(img);
        function tryNext() {
          if (i >= attempts.length) return cb('图片过大，压缩后仍超出本机存储上限，请换小一点的图片');
          var dataUrl = encode(img, attempts[i][0], attempts[i][1]);
          i++;
          if (!dataUrl) return cb('图片编码失败，请重试');
          if (dataUrl.length > 2.3 * 1024 * 1024) return tryNext();
          var raw = readRaw();
          raw.imageDataUrl = dataUrl;
          raw.bgType = 'image';
          raw._imgLum = lum;
          if (raw.opacity == null || !isFinite(Number(raw.opacity))) raw.opacity = 0.7;
          if (saveRaw(raw)) {
            state = normalize(raw);
            apply(); refreshUI(); dispatchChange(state, window.FuyaoBg._light);
            return cb(null, { saved: true, bytes: dataUrl.length });
          }
          return tryNext();
        }
        tryNext();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- UI 组件 ---------- */
  function ensureUiCss() {
    if (document.getElementById('fgBgUiCss')) return;
    var st = document.createElement('style');
    st.id = 'fgBgUiCss';
    st.textContent = [
      '.fg-bg-panel{--fg-line:rgba(128,128,128,.26);display:flex;flex-direction:column;gap:10px;font-size:12px;color:inherit}',
      '.fg-bg-types{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}',
      '.fg-type{appearance:none;-webkit-appearance:none;border:1px solid var(--fg-line);background:rgba(128,128,128,.08);color:inherit;',
      'border-radius:9px;padding:8px 4px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;line-height:1.2;white-space:nowrap}',
      '.fg-type:hover{background:rgba(128,128,128,.16)}',
      '.fg-type.on{border-color:#ff9a5e;color:#ff9a5e;background:rgba(255,154,94,.14)}',
      'body.on-light .fg-type.on{color:#c2410c;border-color:#ff7a3d;background:rgba(255,122,61,.12)}',
      '.fg-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--fg-line);',
      'border-radius:10px;background:rgba(128,128,128,.05)}',
      '.fg-row[hidden],.fg-wall[hidden],.fg-wall-tools[hidden]{display:none!important}',
      '.fg-label{font-size:11.5px;opacity:.78;white-space:nowrap}',
      '.fg-swatches{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.fg-dot{width:22px;height:22px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0;',
      'box-shadow:inset 0 0 0 1px rgba(128,128,128,.28);flex:0 0 auto}',
      '.fg-dot.on{border-color:#ff9a5e;box-shadow:0 0 0 2px rgba(255,154,94,.25)}',
      '.fg-color{width:30px;height:30px;padding:0;border:1px solid var(--fg-line);border-radius:50%;background:none;cursor:pointer;',
      'overflow:hidden;flex:0 0 auto}',
      '.fg-color::-webkit-color-swatch-wrapper{padding:2px}',
      '.fg-color::-webkit-color-swatch{border:none;border-radius:50%}',
      '.fg-hex{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;opacity:.78}',
      '.fg-arrow{opacity:.5}',
      '.fg-wall{border:1px solid var(--fg-line);border-radius:11px;padding:10px;background:rgba(128,128,128,.05);display:flex;flex-direction:column;gap:9px}',
      'body.on-light .fg-row,body.on-light .fg-wall{border-color:rgba(0,0,0,.12);background:rgba(0,0,0,.025)}',
      '.fg-drop{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-height:88px;padding:8px;',
      'border:1px dashed rgba(128,128,128,.55);border-radius:10px;background:rgba(128,128,128,.04);color:inherit;font:inherit;',
      'cursor:pointer;overflow:hidden;text-align:center}',
      '.fg-drop:hover,.fg-drop.drag{border-color:#ff9a5e;background:rgba(255,154,94,.08)}',
      '.fg-drop.has{min-height:116px;border-style:solid;border-color:rgba(255,154,94,.55)}',
      '.fg-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.9;pointer-events:none}',
      '.fg-drop-txt{position:relative;z-index:1;font-size:11.5px;line-height:1.6;padding:4px 10px;border-radius:7px;',
      'background:rgba(11,18,32,.55);color:#fff}',
      '.fg-drop:not(.has) .fg-drop-txt{background:transparent;color:inherit;opacity:.78;padding:0}',
      '.fg-wall-tools{display:flex;flex-direction:column;gap:2px}',
      '.fg-dim-head{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;opacity:.88}',
      '.fg-dim{-webkit-appearance:none;appearance:none;width:100%;height:4px;border-radius:999px;background:rgba(128,128,128,.3);',
      'outline:none;margin:8px 0 6px;cursor:pointer}',
      '.fg-dim::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;border-radius:50%;background:#ff9a5e;',
      'border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer}',
      '.fg-wall-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}',
      '.fg-clear{border:1px solid var(--fg-line);background:transparent;color:inherit;border-radius:7px;padding:4px 9px;',
      'font:inherit;font-size:11px;cursor:pointer;opacity:.82}',
      '.fg-clear:hover{opacity:1;border-color:#ff6b6b;color:#ff6b6b}',
      '.fg-msg{font-size:11px;min-height:15px;line-height:1.5;opacity:.85}',
      '.fg-msg.err{color:#ff6b6b;opacity:1}',
      '.fg-msg.ok{color:#22b573;opacity:1}',
      'body.on-light .fg-msg.ok{color:#0a8a52}',
      '@media(max-width:520px){.fg-bg-types{gap:5px}.fg-type{padding:8px 2px;font-size:11.5px}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  function mount(target) {
    if (typeof target === 'string') target = document.getElementById(target);
    if (!target || target.__fgBgMounted) return target && target.__fgBgMounted ? target.__fgBgMounted : null;
    ensureUiCss();
    var root = document.createElement('div');
    root.className = 'fg-bg-panel';
    root.innerHTML = [
      '<div class="fg-bg-types" role="group" aria-label="背景类型">',
      '  <button type="button" class="fg-type" data-fg-type="default">默认</button>',
      '  <button type="button" class="fg-type" data-fg-type="pure">纯色</button>',
      '  <button type="button" class="fg-type" data-fg-type="gradient">渐变</button>',
      '  <button type="button" class="fg-type" data-fg-type="image">壁纸</button>',
      '</div>',
      '<div class="fg-row" data-fg-pure-row hidden>',
      '  <span class="fg-label">纯色</span>',
      '  <div class="fg-swatches" data-fg-pure-swatches></div>',
      '  <input type="color" class="fg-color" data-fg-pure-custom value="#16213e" title="自定义纯色">',
      '  <span class="fg-hex" data-fg-pure-hex>#16213e</span>',
      '</div>',
      '<div class="fg-row" data-fg-grad-row hidden>',
      '  <span class="fg-label">渐变</span>',
      '  <div class="fg-swatches" data-fg-grad-swatches></div>',
      '  <input type="color" class="fg-color" data-fg-grad-a value="#ffecd2" title="起始色">',
      '  <span class="fg-arrow">→</span>',
      '  <input type="color" class="fg-color" data-fg-grad-b value="#fcb69f" title="结束色">',
      '</div>',
      '<div class="fg-wall" data-fg-wall hidden>',
      '  <button type="button" class="fg-drop" data-fg-drop>',
      '    <img class="fg-thumb" data-fg-thumb alt="" hidden>',
      '    <span class="fg-drop-txt" data-fg-drop-txt>点击选择壁纸</span>',
      '  </button>',
      '  <input type="file" accept="image/*" data-fg-file hidden>',
      '  <div class="fg-wall-tools" data-fg-tools hidden>',
      '    <div class="fg-dim-head"><span>遮罩浓度</span><span data-fg-dim-val>30%</span></div>',
      '    <input type="range" class="fg-dim" min="0" max="100" step="1" value="30" data-fg-dim>',
      '    <div class="fg-wall-foot">',
      '      <button type="button" class="fg-clear" data-fg-clear>移除壁纸</button></div>',
      '  </div>',
      '  <div class="fg-msg" data-fg-msg></div>',
      '</div>'
    ].join('');
    target.appendChild(root);

    function q(sel) { return root.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
    var typeBtns = qa('[data-fg-type]');
    var pureRow = q('[data-fg-pure-row]');
    var gradRow = q('[data-fg-grad-row]');
    var wallBox = q('[data-fg-wall]');
    var wallDrop = q('[data-fg-drop]');
    var wallThumb = q('[data-fg-thumb]');
    var wallTxt = q('[data-fg-drop-txt]');
    var fileInput = q('[data-fg-file]');
    var tools = q('[data-fg-tools]');
    var dimRange = q('[data-fg-dim]');
    var dimVal = q('[data-fg-dim-val]');
    var clearBtn = q('[data-fg-clear]');
    var msgEl = q('[data-fg-msg]');
    var pureCustom = q('[data-fg-pure-custom]');
    var pureHex = q('[data-fg-pure-hex]');
    var gradA = q('[data-fg-grad-a]');
    var gradB = q('[data-fg-grad-b]');

    // 色板
    var pureWrap = q('[data-fg-pure-swatches]');
    PURE_PRESETS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'fg-dot'; b.setAttribute('data-fg-pure', c);
      b.title = c; b.style.background = c;
      pureWrap.appendChild(b);
    });
    var gradWrap = q('[data-fg-grad-swatches]');
    GRAD_PRESETS.forEach(function (g, idx) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'fg-dot'; b.setAttribute('data-fg-grad', String(idx));
      b.title = '渐变'; b.style.background = g;
      gradWrap.appendChild(b);
    });

    function showMsg(text, kind) {
      msgEl.textContent = text || '';
      msgEl.className = 'fg-msg' + (kind ? ' ' + kind : '');
    }
    function update() {
      var st = current();
      var type = st.bgType || 'default';
      typeBtns.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-fg-type') === type); });
      pureRow.hidden = type !== 'pure';
      gradRow.hidden = type !== 'gradient';
      wallBox.hidden = type !== 'image';

      qa('[data-fg-pure]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-fg-pure') === st.pureColor); });
      pureCustom.value = st.pureColor;
      pureHex.textContent = st.pureColor;

      qa('[data-fg-grad]').forEach(function (b) {
        b.classList.toggle('on', GRAD_PRESETS[+b.getAttribute('data-fg-grad')] === st.gradient);
      });
      var gp = gradientPair(st.gradient);
      gradA.value = gp[0]; gradB.value = gp[1];

      var has = !!st.imageDataUrl;
      wallDrop.classList.toggle('has', has);
      if (has) {
        if (wallThumb.getAttribute('src') !== st.imageDataUrl) wallThumb.src = st.imageDataUrl;
        wallThumb.hidden = false;
        wallTxt.textContent = '已设置壁纸 · 点击更换';
      } else {
        wallThumb.hidden = true;
        wallThumb.removeAttribute('src');
        wallTxt.textContent = '点击选择壁纸';
      }
      tools.hidden = !has;
      var dim = Math.round((st.opacity != null ? st.opacity : 0.7) * 100);
      dim = Math.max(0, Math.min(100, dim));
      dimRange.value = String(dim);
      dimVal.textContent = dim + '%';
    }

    // 类型切换
    typeBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        showMsg('');
        var type = b.getAttribute('data-fg-type');
        var r = set({ bgType: type });
        if (!r.ok) showMsg('保存失败，请检查本机存储空间', 'err');
      });
    });
    // 纯色
    pureWrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fg-pure]'); if (!b) return;
      set({ pureColor: b.getAttribute('data-fg-pure'), bgType: 'pure' });
    });
    pureCustom.addEventListener('input', function () {
      var v = normHex(pureCustom.value, '#16213e');
      pureHex.textContent = v;
      set({ pureColor: v, bgType: 'pure' }, { live: true });
    });
    pureCustom.addEventListener('change', function () {
      var v = normHex(pureCustom.value, '#16213e');
      set({ pureColor: v, bgType: 'pure' });
    });
    // 渐变
    gradWrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fg-grad]'); if (!b) return;
      var g = GRAD_PRESETS[+b.getAttribute('data-fg-grad')];
      if (g) set({ gradient: g, bgType: 'gradient' });
    });
    function gradLive(saveNow) {
      var g = 'linear-gradient(135deg,' + gradA.value + ' 0%,' + gradB.value + ' 100%)';
      if (saveNow) set({ gradient: g, bgType: 'gradient' });
      else set({ gradient: g, bgType: 'gradient' }, { live: true });
    }
    gradA.addEventListener('input', function () { gradLive(false); });
    gradB.addEventListener('input', function () { gradLive(false); });
    gradA.addEventListener('change', function () { gradLive(true); });
    gradB.addEventListener('change', function () { gradLive(true); });

    // 壁纸选择 / 拖拽
    function handleFile(f) {
      if (!f) return;
      showMsg('正在处理图片…');
      saveWallpaperFile(f, function (err, res) {
        if (err) { showMsg(err, 'err'); return; }
        showMsg('壁纸已应用并保存', 'ok');
      });
    }
    wallDrop.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      handleFile(f);
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      wallDrop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); wallDrop.classList.add('drag'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      wallDrop.addEventListener(ev, function (e) { e.preventDefault(); wallDrop.classList.remove('drag'); });
    });
    wallDrop.addEventListener('drop', function (e) {
      e.preventDefault(); e.stopPropagation(); wallDrop.classList.remove('drag');
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleFile(f);
    });

    // 遮罩浓度：拖动实时预览，松手保存
    dimRange.addEventListener('input', function () {
      var dim = Number(dimRange.value) || 0;
      dimVal.textContent = dim + '%';
      set({ opacity: dim / 100 }, { live: true });
    });
    dimRange.addEventListener('change', function () {
      var dim = Number(dimRange.value) || 0;
      set({ opacity: dim / 100 });
    });
    clearBtn.addEventListener('click', function () {
      var raw = readRaw();
      raw.imageDataUrl = ''; raw.bgType = 'default'; raw._imgLum = 0.5;
      if (saveRaw(raw)) {
        state = normalize(raw);
        apply(); refreshUI(); dispatchChange(state, window.FuyaoBg._light);
        showMsg('已移除壁纸', 'ok');
      } else {
        showMsg('保存失败，请检查本机存储空间', 'err');
      }
    });

    var api = { root: root, update: update };
    target.__fgBgMounted = api;
    mounts.push(api);
    update();
    return api;
  }

  /* ---------- 对外接口 ---------- */
  window.FuyaoBg = {
    KEY: KEY,
    read: function () { return normalize(readRaw()); },
    getState: function () { return current(); },
    effectiveType: function () { return effectiveType(current()); },
    isLight: function () { var st = current(); return computeLight(st, effectiveType(st)); },
    apply: function () { apply(); notify(); return current(); },
    set: set,
    flush: flushSave,
    saveWallpaperFile: saveWallpaperFile,
    mount: mount
  };

  /* ---------- 首屏立即应用 + 事件 ---------- */
  ensureCss();
  state = normalize(readRaw());
  apply();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      apply(); refreshUI(); dispatchChange(current(), window.FuyaoBg._light);
    });
  } else {
    refreshUI(); dispatchChange(current(), window.FuyaoBg._light);
  }
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY && e.key != null) return;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    dirty = false;
    state = normalize(readRaw());
    var v = apply(); refreshUI(); dispatchChange(state, v.light);
  });
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushSave(); });
})();
