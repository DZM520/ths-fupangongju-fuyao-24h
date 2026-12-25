/* ============================================================
 * shared-theme-ui.js — 全站统一外观设置组件（每页可设、一处改全站同步）
 * 用法：在页面 </body> 前 <script src="/shared-theme-ui.js"></script>
 * 数据：localStorage 'fuyao_dash_theme'（与 dashboard 等页共用同一键）
 * 同步：写键后其它页通过 storage 事件自动跟随
 * 功能：背景 / 壁纸 / 字体 / 字号 / 字重 / 文字阴影（全站统一）
 * ============================================================ */
(function () {
  'use strict';
  var KEY = 'fuyao_dash_theme';
  var DEF = {
    color: '#ff9a5e', bgType: 'default', pureColor: '#16213e',
    gradient: 'linear-gradient(135deg,#ffecd2 0%,#fcb69f 100%)',
    imageDataUrl: '', opacity: 0.7,
    fontFamily: '', fontSize: 1, bold: false, italic: false,
    // 阴影：shadowOn开关 + 角度/距离/模糊/颜色
    shadowOn: false, shadowAngle: 45, shadowDist: 1, shadowBlur: 0, shadowColor: '#000000', shadowAlpha: 0.7,
    // 描边：strokeOn开关 + 宽度/颜色
    strokeOn: false, strokeWidth: 0.8, strokeColor: '#000000'
  };
  var FONTS = [
    { n: '跟随系统', v: '' },
    { n: '楷体', v: 'KaiTi,"楷体",serif' },
    { n: '宋体', v: 'SimSun,"宋体",serif' }
  ];
  // 候选字体库：用于 Canvas 探测（无需权限也能查出真实安装的字体）
  var CANDIDATE_FONTS = [
    // 中文字体
    'Microsoft YaHei','微软雅黑','SimHei','黑体','SimSun','宋体','KaiTi','楷体','FangSong','仿宋',
    'Microsoft JhengHei','微软正黑体','PMingLiU','新细明体','MingLiU','细明体','NSimSun','新宋体',
    'STSong','华文宋体','STKaiti','华文楷体','STHeiti','华文黑体','STFangsong','华文仿宋',
    'SimYou','华文行楷','STXingkai','STXinwei','华文新魏','STLiti','华文隶书','FZShuTi','方正舒体',
    'YouYuan','幼圆','LiSu','隶书','Microsoft YaHei UI','DengXian','等线','DengXian Light',
    'HarmonyOS Sans SC','Noto Sans CJK SC','Source Han Sans SC','思源黑体','Alibaba PuHuiTi','阿里妈妈',
    // 西文字体
    'Arial','Arial Black','Arial Narrow','Arial Rounded MT Bold','Times New Roman','Verdana','Tahoma',
    'Georgia','Courier New','Comic Sans MS','Impact','Segoe UI','Calibri','Cambria','Candara','Consolas',
    'Franklin Gothic Medium','Garamond','Helvetica','Helvetica Neue','Lucida Console','Lucida Sans Unicode',
    'Microsoft Sans Serif','Palatino Linotype','Trebuchet MS','MS Gothic','MS PGothic','MS Mincho',
    'Bahnschrift','Baskerville Old Face','Book Antiqua','Bookman Old Style','Century Gothic','Constantia',
    'Corbel','Didot','Felix Titling','Forte','Gill Sans','Ink Free','Jokerman','Leelawadee UI','Lucida Bright',
    'Modern Love','MS Reference Sans Serif','Niagara','Palatino','Perpetua','Rockwell','Sylfaen','Tw Cen MT',
    'Vladimir Script','Wide Latin','Agency FB','Algerian','Aldrich','Anton','Bauer Bodoni','Bebas Neue',
    'Bell MT','Berlin Sans FB','Bernard MT Condensed','Blackadder ITC','Bodoni MT','Bradley Hand ITC',
    'Britannic','Broadway','Brush Script MT','Castellar','Century Schoolbook','Copperplate','Curlz MT',
    'Edwardian Script ITC','Engravers MT','Eras','Fantasy','Fedaros','Franklin Gothic','Freestyle Script',
    'French Script MT','Gigi','Goudy Old Style','Grilled Cheese BTN','Harlow Solid Italic','Harrington',
    'High Tower Text','Informal Roman','Javanese Text','Kristen ITC','Kunstler Script','Lavender',
    'League Gothic','Lobster','Lucida Calligraphy','Lucida Handwriting','Magneto','Maiandra GD','Matura MT Script',
    'Mistral','Monotype Corsiva','OCR A Extended','Old English Text MT','Onyx','Papyrus','Parchment',
    'Playbill','Poor Richard','Pristina','Promptr','Rage Italic','Ravie','Robert Grumboldt','Roosewood',
    'Sans Serif Collection','Scramble','Script MT Bold','Segoe Print','Segoe Script','Showcard Gothic',
    'Snap ITC','Stencil','Stop','Tempera','Titan One','Tw Cen MT Condensed','VAG Rounded','Viner Hand ITC',
    'Vivaldi','Webdings','Wingdings','Wingdings 2','Wingdings 3'
  ];
  // 内置常见中文字体名（保证在任何环境下都排在最前，不依赖服务端/探测）
  // 平台判定
  var UA = navigator.userAgent || '';
  var IS_IOS = /iPhone|iPad|iPod|iOS/i.test(UA) || /Macintosh.*Mobile/i.test(UA);
  var IS_ANDROID = /Android/i.test(UA);
  var IS_MOBILE = IS_IOS || IS_ANDROID;
  // 移动平台原生字体（放在候选里，确保在手机上有可选的真实字体）
  var MOBILE_FONTS = IS_IOS
    ? ['PingFang SC', '苹方', 'Heiti SC', '黑体-简', 'Songti SC', '宋体-简', 'STSong', '华文宋体',
       'Kaiti SC', '楷体-简', 'STKaiti', '华文楷体', 'Arial Unicode MS', '系统默认']
    : IS_ANDROID
    ? ['Noto Sans CJK SC', '思源黑体', 'Noto Serif CJK SC', '思源宋体', 'Droid Sans Fallback',
       'Roboto', 'Source Han Sans SC', 'Source Han Serif SC', '系统默认']
    : [];
  var CN_FONTS_BUILTIN = (IS_MOBILE ? MOBILE_FONTS.concat(['系统默认']) : []).concat([
    '微软雅黑', 'Microsoft YaHei', '黑体', 'SimHei', '宋体', 'SimSun',
    '楷体', 'KaiTi', '仿宋', 'FangSong', '华文宋体', '华文黑体', '华文楷体', '华文仿宋',
    '华文行楷', '华文新魏', '华文隶书', '华文彩云', '华文琥珀', '华文细黑', '华文中宋',
    '方正舒体', '方正姚体', '幼圆', '隶书', '等线', 'DengXian', '新宋体', '新细明体',
    '微软正黑体', 'PMingLiU', 'AI神笔苏超体', '墨趣古风体', '南构无恙行书',
    '平方赖江湖飞扬体', '平方赖江湖琅琊体', '张穸洛浮生楷体', '智勇大同体', '方正准圆_GBK', '鸿雷板书简体-正式版']);
  var deviceFonts = null; // 缓存：读取到的设备字体 family 名数组
  var fontSource = '';    // 'api' | 'canvas' | 'fallback'
  // 探测某个字体在当前设备上是否真实可用（Canvas 宽度差）
  function fontExists(family) {
    try {
      var c = document.createElement('canvas').getContext('2d');
      var s = 'mmmmmmmmmmlliWWW@#中文测试0123';
      c.font = '72px monospace'; var m0 = c.measureText(s).width;
      c.font = '72px sans-serif'; var s0 = c.measureText(s).width;
      c.font = '72px serif'; var r0 = c.measureText(s).width;
      c.font = '72px "' + family + '",monospace'; var m1 = c.measureText(s).width;
      c.font = '72px "' + family + '",sans-serif'; var s1 = c.measureText(s).width;
      c.font = '72px "' + family + '",serif'; var r1 = c.measureText(s).width;
      return Math.abs(m1-m0) > 0.1 || Math.abs(s1-s0) > 0.1 || Math.abs(r1-r0) > 0.1;
    } catch (e) { return false; }
  }
  // 检测字体能否正常应用（真实加载 + 中文字符渲染对比）；返回 Promise<boolean>
  // 原理：与一个必定不存在的字体比中文字符宽度，若相同说明该字体对中文无效（回退了）→ 不可用
  function checkFontUsable(fontName, cb) {
    // 用拉丁+符号混合串测宽度（中文在多数等宽字体里宽度相同，无法区分；拉丁差异大）
    var probe = 'WiiiiiMMMM@#1lI0OQ Encyclopaedia 中文';
    function measure(fam) {
      var c = document.createElement('canvas').getContext('2d');
      c.font = '72px ' + fam;
      var m = c.measureText(probe);
      return [m.width, m.actualBoundingBoxAscent || 0, m.actualBoundingBoxDescent || 0];
    }
    function differs(a, b) {
      return Math.abs(a[0]-b[0]) > 0.5 || Math.abs(a[1]-b[1]) > 0.5 || Math.abs(a[2]-b[2]) > 0.5;
    }
    var fake = measure('"__no_such_font_zzz__"');   // 必定回退的基准
    function decide() {
      var actual = measure('"' + fontName + '"');
      return differs(actual, fake);                  // 与目标不同 → 字体真实生效
    }
    // 打包字体先让浏览器真实加载；用 load 返回的 FontFace 数组长度判定，
    // 绝不能用 document.fonts.check——它在很多浏览器里对任何字体（含不存在的假字体）都返回 true，
    // 会导致过滤完全失效、成百上千个无效别名混进列表，点了没反应。
    if (window.document && document.fonts && document.fonts.load) {
      document.fonts.load('72px "' + fontName + '"', probe).then(function (arr) {
        cb((arr && arr.length > 0) || decide());
      }).catch(function () { cb(decide()); });
    } else cb(decide());
  }
  // 批量过滤出可用字体（不可用的直接隐藏，不出现在列表里）
  function filterUsable(names, cb) {
    var out = [], pending = names.length;
    if (!pending) { cb([]); return; }
    names.forEach(function (n) {
      checkFontUsable(n, function (ok) { if (ok) out.push(n); if (--pending === 0) cb(out); });
    });
  }
  // Canvas 字体探测：用 XeTeX 图标字体技巧，字体存在时宽度与基准不同（无需任何权限）
  function canvasDetect(cb) {
    try {
      var canvas = document.createElement('canvas');
      var ctx = canvas.getContext('2d');
      var testStr = 'mmmmmmmmmmlliWWW@#0123';
      var bases = ['monospace', 'sans-serif', 'serif'];
      var baseW = {};
      bases.forEach(function (b) { ctx.font = '72px ' + b; baseW[b] = ctx.measureText(testStr).width; });
      var found = [];
      CANDIDATE_FONTS.forEach(function (f) {
        var ok = bases.some(function (b) {
          ctx.font = '72px "' + f + '",' + b;
          return Math.abs(ctx.measureText(testStr).width - baseW[b]) > 0.1;
        });
        if (ok) found.push(f);
      });
      cb(found);
    } catch (e) { cb([]); }
  }
  // 读取设备本地字体：① 本机 8790 服务读系统注册表（最全，无需授权）
  //                    ② queryLocalFonts API（需授权）③ Canvas 探测 ④ 候选库兜底
  // 字体排序：移动端把平台原生字体（白名单）强制排最前，点了立刻有可见效果；桌面中文优先
  function sortFonts(arr) {
    // 移动端预算一次探测结果（避免每个比较都 canvas 测，卡顿）
    var existsCache = null;
    if (IS_MOBILE) {
      existsCache = {};
      arr.forEach(function (f) { existsCache[f] = fontExists(f); });
    }
    var rank = function (f) {
      if (IS_MOBILE) {
        var ok = existsCache[f] ? 0 : 1;             // 真实存在的排最前
        if (ok === 0) {
          var i = MOBILE_FONTS.indexOf(f);
          return i >= 0 ? i : 50;                     // 其中平台原生字体更靠前
        }
        return 100;                                  // 设备上没有的排最后
      }
      return 0;
    };
    return arr.slice().sort(function (a, b) {
      var ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      var ca = /[\u4e00-\u9fa5]/.test(a) ? 0 : 1;
      var cb = /[\u4e00-\u9fa5]/.test(b) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return a.localeCompare(b, 'zh-CN');
    });
  }
  // 合并内置中文 + 探测字体，中文优先排序
  function mergeFonts(arr) {
    var set = {}, out = [];
    CN_FONTS_BUILTIN.concat(arr || []).forEach(function (f) {
      f = String(f).trim();
      if (f && !set[f]) { set[f] = 1; out.push(f); }
    });
    out = sortFonts(out);
    return out;
  }
  // 字体白名单已固定为 3 项（跟随系统/楷体/宋体），不再探测设备字体，避免首屏卡顿。
  function loadDeviceFonts(cb, force) {
    deviceFonts = []; fontSource = 'system'; cb([]);
  }
  var SIZES = [
    { n: '10px', v: 0.75 }, { n: '12px', v: 0.88 }, { n: '14px', v: 1 }, { n: '16px', v: 1.12 },
    { n: '18px', v: 1.25 }, { n: '20px', v: 1.4 }, { n: '22px', v: 1.55 }
  ];
  // 十六进制颜色 → rgba（供阴影透明度用）
  function hexToRgba(hex, alpha) {
    var c = String(hex || '#000000').replace('#', '');
    if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
    var r = parseInt(c.substr(0,2),16) || 0, g = parseInt(c.substr(2,2),16) || 0, b = parseInt(c.substr(4,2),16) || 0;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }
  // 由角度+距离+模糊+颜色+透明度生成 CSS text-shadow
  function buildShadow(t) {
    if (!t.shadowOn) return 'none';
    var rad = (t.shadowAngle || 0) * Math.PI / 180;
    var x = Math.cos(rad) * (t.shadowDist || 0);
    var y = Math.sin(rad) * (t.shadowDist || 0);
    return x.toFixed(2) + 'px ' + y.toFixed(2) + 'px ' + (t.shadowBlur || 0) + 'px ' + hexToRgba(t.shadowColor, t.shadowAlpha != null ? t.shadowAlpha : 0.7);
  }
  var COLORS = ['#ff9a5e', '#4caf50', '#9c27b0', '#ff9800', '#f44336', '#e91e63', '#00bcd4', '#ffeb3b'];
  var PURES = ['#16213e', '#0d1117', '#1b2838', '#e8eef5', '#f4efe6', '#ffffff'];
  var GRADS = [
    'linear-gradient(135deg,#ffecd2 0%,#fcb69f 100%)',
    'linear-gradient(135deg,#0f2027 0%,#203a43 50%,#2c5364 100%)',
    'linear-gradient(135deg,#f5f7fa 0%,#c3cfe2 100%)',
    'linear-gradient(135deg,#ffecd2 0%,#fcb69f 100%)',
    'linear-gradient(135deg,#141e30 0%,#243b55 100%)'
  ];

  function load() {
    var t = {};
    for (var k in DEF) t[k] = DEF[k];
    try {
      var v = localStorage.getItem(KEY);
      if (v) { var o = JSON.parse(v); for (var k2 in o) t[k2] = o[k2]; }
    } catch (e) {}
    return t;
  }
  function save(t) {
    try { t._mt = Date.now(); localStorage.setItem(KEY, JSON.stringify(t)); return true; }
    catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, t, { imageDataUrl: '' }))); }
      catch (_) {}
      return false;
    }
  }
  // 相对亮度
  function relLum(hex) {
    var c = String(hex || '').replace('#', '');
    var h = c.length === 3 ? c[0] + c[0] + c[1] + c[1] + c[2] + c[2] : c;
    if (h.length !== 6) return 0.05;
    function ch(i) { return parseInt(h.substr(i, 2), 16) / 255; }
    function f(v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(ch(0)) + 0.7152 * f(ch(2)) + 0.0722 * f(ch(4));
  }
  /* 把计算后的 rgb()/rgba() 也换成相对亮度，判断明暗用真实渲染色最靠谱 */
  function lumOfColor(s) {
    var m = String(s || '').match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (!m) return null;
    function f(v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]);
  }
  /* 各页 HTML 里还各带一份旧版 apply()，明暗判断各有各的错法（把深底当浅底）。
     这里统一按「真正渲染出来的底色」再校正一次，谁的错都兜住。 */
  function applyContrast(light) {
    var b = document.body; if (!b) return;
    var r = document.documentElement;
    b.classList.toggle('on-light', !!light);
    r.style.setProperty('--panel', light ? 'rgba(255,255,255,.92)' : '#141d2f');
    r.style.setProperty('--panelSolid', light ? '#ffffff' : '#0e1727');
    r.style.setProperty('--text', light ? '#16202e' : '#e6edf7');
    r.style.setProperty('--dim', light ? '#4a5f78' : '#8fa3c0');
    r.style.setProperty('--line', light ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.07)');
  }
  /* 明暗判定统一归 FuyaoBg 管（背景、壁纸、遮罩浓度都在那边算），这里只负责同步文字/面板变量 */
  function fixContrastByRealBg() {
    try {
      if (!document.body) return;
      var light = window.FuyaoBg ? window.FuyaoBg.isLight() : true;
      applyContrast(light);
    } catch (e) {}
  }
  window.__fuyaoFixContrast = fixContrastByRealBg;
  /* 首帧后多次校正：各页自己的 apply() 可能晚一步跑，这里跟着多校几趟 */
  (function () {
    function run() { fixContrastByRealBg(); }
    function burst() { setTimeout(run, 30); setTimeout(run, 260); setTimeout(run, 900); }
    if (document.readyState !== 'loading') burst();
    document.addEventListener('DOMContentLoaded', burst);
    window.addEventListener('load', function () { setTimeout(run, 60); });
    window.addEventListener('resize', run);
    window.addEventListener('storage', function () { setTimeout(run, 60); });
  })();
  function bgLum(t) {
    if (t.bgType === 'pure') return relLum(t.pureColor);
    if (t.bgType === 'gradient') {
      var m = String(t.gradient || '').match(/#[0-9a-fA-F]{3,6}/g);
      return m && m.length ? m.reduce(function (s, c) { return s + relLum(c); }, 0) / m.length : 0.05;
    }
    // 壁纸：用图像原始亮度判定明暗（不乘遮罩透明度，否则浅色壁纸被遮罩稀释后误判为深色、文字不变浅看不清）
    if (t.bgType === 'image') return 0.05; /* 实际底色固定 #0b1220 */
    /* 默认就是全站统一的深底 #0b1220，不能按旧的「红黄渐变浅底」判，
       否则每一页都会被当成浅色，套上深色文字，深底深字看不清 */
    return 0.05;
  }
  // ---------- 全站区块比例布局：统一交给 block-drag.js（分割线拖拽）----------
  function pageKeyOf() { return (location.pathname || 'page').replace(/[^\w]/g, '_'); }
  function applyBlockSizes(t) {
    if (window.FuyaoBlockResize) window.FuyaoBlockResize.apply(t);
  }
  function renderBlockControls(t) {
    if (window.FuyaoBlockResize) window.FuyaoBlockResize.renderControls(t);
  }

  // ---------- 字号缩放：按倍率重写 CSS font-size，绝不缩放 body / 100vh / 1320 网格 ----------
  var _FS_PX_RE = /^\s*(-?\d*\.?\d+)px\s*$/i;
  var _FS_VAR_RE = /^\s*var\(\s*(--[\w-]+)\s*\)\s*$/i;
  function _fsBasePx(val, el) {
    val = String(val || '').trim();
    if (!val) return null;
    var m = val.match(_FS_PX_RE);
    if (m) return parseFloat(m[1]);
    m = val.match(_FS_VAR_RE);
    if (m) {
      var raw = '';
      try { raw = getComputedStyle(el || document.documentElement).getPropertyValue(m[1]).trim(); } catch (e) {}
      var m2 = raw.match(_FS_PX_RE);
      if (m2) return parseFloat(m2[1]);
    }
    return null;
  }
  function _scaleRuleList(rules, fs) {
    if (!rules) return;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      try {
        if (r.type === 1 && r.style) {
          var base = r.__fnFsBase;
          if (base == null) {
            base = _fsBasePx(r.style.getPropertyValue('font-size'), document.documentElement);
            if (base != null) {
              try { Object.defineProperty(r, '__fnFsBase', { value: base, writable: true, configurable: true, enumerable: false }); }
              catch (_) { r.__fnFsBase = base; }
            }
          }
          if (base != null) {
            var pr = r.style.getPropertyPriority('font-size');
            r.style.setProperty('font-size', (Math.round(base * fs * 1000) / 1000) + 'px', pr);
          }
        } else if (r.cssRules && r.type !== 7 && r.type !== 1) {
          _scaleRuleList(r.cssRules, fs);
        }
      } catch (e) {}
    }
  }
  function _scaleInlineEl(el, fs) {
    if (!el || el.nodeType !== 1 || !el.style) return;
    var base = el.__fnFsBase;
    if (base == null && /font-size\s*:/i.test(el.getAttribute('style') || '')) {
      base = _fsBasePx(el.style.getPropertyValue('font-size'), el);
      if (base != null) {
        try { Object.defineProperty(el, '__fnFsBase', { value: base, writable: true, configurable: true, enumerable: false }); }
        catch (_) { el.__fnFsBase = base; }
      }
    }
    if (base != null) {
      var pr = el.style.getPropertyPriority('font-size');
      el.style.setProperty('font-size', (Math.round(base * fs * 1000) / 1000) + 'px', pr);
    }
  }
  function _scaleInlineTree(root, fs) {
    if (!root || root.nodeType !== 1) return;
    if (root.getAttribute && /font-size\s*:/i.test(root.getAttribute('style') || '')) _scaleInlineEl(root, fs);
    if (root.querySelectorAll) {
      var list = root.querySelectorAll('[style*="font-size"]');
      for (var i = 0; i < list.length; i++) _scaleInlineEl(list[i], fs);
    }
  }
  function applyFontScale(fs) {
    fs = Number(fs);
    if (!(fs > 0)) fs = 1;
    var de = document.documentElement;
    // 切换瞬间禁用过渡：避免 font-size 过渡把导航条/容器高度慢慢撑开，导致拖拽比例在过渡中途锁错高度
    try { de.classList.add('fn-font-scaling'); } catch (e) {}
    clearTimeout(applyFontScale._t);
    applyFontScale._t = setTimeout(function () { try { de.classList.remove('fn-font-scaling'); } catch (e) {} }, 80);
    var b = document.body;
    if (b && b.style && (b.style.zoom || b.style.getPropertyValue('zoom'))) {
      b.style.removeProperty('zoom');
    }
    var sheets = document.styleSheets || [];
    for (var i = 0; i < sheets.length; i++) {
      try { _scaleRuleList(sheets[i].cssRules, fs); } catch (e) {}
    }
    _scaleInlineTree(document.documentElement, fs);
  }
  window.FuyaoApplyFontScale = applyFontScale;
  (function watchFontScale() {
    function curFs() { var v = load().fontSize; return v != null && v > 0 ? v : 1; }
    try {
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes || [];
          for (var j = 0; j < added.length; j++) {
            var n = added[j];
            if (n && n.nodeType === 1 && (n.tagName === 'STYLE' || n.tagName === 'LINK')) {
              try { applyFontScale(curFs()); } catch (_) {}
              return;
            }
          }
        }
      });
      if (document.head) mo.observe(document.head, { childList: true });
    } catch (e) {}
    function lateInline() { try { _scaleInlineTree(document.body, curFs()); } catch (_) {} }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { lateInline(); setTimeout(lateInline, 200); });
    } else { lateInline(); setTimeout(lateInline, 200); }
    window.addEventListener('load', function () { setTimeout(lateInline, 60); });
  })();

  // 本地即时应用（storage 事件在别的页触发时也会走这里）
  function apply(t) {
    var b = document.body;
    var root = document.documentElement;
    // 字体：字号用倍率（1=默认），黑体/阴影/粗体通过 body class 生效
    root.style.setProperty('--accent', '#ff9a5e'); /* 主题色已移除，固定暖橙 */
    root.style.setProperty('--font-scale', t.fontSize != null ? t.fontSize : 1);
    root.style.setProperty('--font-family-override', t.fontFamily || '');
    b.classList.toggle('st-bold', !!t.bold);
    b.classList.toggle('st-italic', !!t.italic);
    b.classList.toggle('st-font-custom', !!t.fontFamily);
    var sh = buildShadow(t);
    root.style.setProperty('--text-shadow-override', sh);
    b.classList.toggle('st-shadow', t.shadowOn);
    // 文字描边：-webkit-text-stroke；颜色默认随背景明暗取反，可手动指定
    var strokeColor = t.strokeColor || (bgLum(t) > 0.5 ? '#ffffff' : '#000000');
    var sw = t.strokeOn ? (t.strokeWidth || 0.8) : 0;
    root.style.setProperty('--text-stroke-width', sw ? sw + 'px' : '0');
    root.style.setProperty('--text-stroke-color', strokeColor);
    b.classList.toggle('st-stroke', !!sw);
    // 字号：只重写 font-size（基准px × 倍率），body / 网格 / 100vh 外框保持不动，避免整页错位
    var fs = t.fontSize != null ? t.fontSize : 1;
    applyFontScale(fs);
    /* 背景/壁纸全部由 theme-bg.js（FuyaoBg）统一渲染，这里只同步明暗与字体 */
    applyContrast(window.FuyaoBg ? window.FuyaoBg.isLight() : true);
    applyBlockSizes(t);
  }
  function commit() {
    var t = load();
    save(t);
    apply(t);          // 本页立即生效
    // 其它页通过 storage 事件同步；同页手动触发一下以确保所有监听者刷新
    try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (e) {}
    syncUI(t);
  }

  // ---------- 注入 CSS ----------
  var css = document.createElement('style');
  css.id = 'sharedThemeCss';
  css.textContent = [
    '/* 全站字体统一：字体 / 粗体 / 阴影（共享设置驱动）+ 锐化渲染 */',
    '/* 切换字号瞬间禁用过渡，保证外框一次到位、不把拖拽比例录在过渡中间 */',
    'html.fn-font-scaling *,html.fn-font-scaling *::before,html.fn-font-scaling *::after{transition:none!important}',
    '/* 自动对比：文字自动描边，颜色随背景明暗取反，任何壁纸都看得清 */',
    'body{--auto-stroke:#0b1220;--auto-glow:rgba(255,255,255,.85)}',
    'body.on-light{--auto-stroke:#ffffff;--auto-glow:rgba(0,0,0,.35);--accent:#c2410c}',
    'body:not(.on-light) h1,body:not(.on-light) h2,body:not(.on-light) h3,body:not(.on-light) b,body:not(.on-light) td,body:not(.on-light) th,body:not(.on-light) .pill,body:not(.on-light) .v{-webkit-text-stroke:.6px var(--auto-stroke);paint-order:stroke fill}',
    'html,body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}',
    'body,body button,body input,body select,body textarea,body th,body td{font-synthesis:none}',
    'body.st-font-custom,body.st-font-custom button,body.st-font-custom input,body.st-font-custom select,body.st-font-custom textarea{font-family:var(--font-family-override)!important}',
    'body.st-bold{font-weight:700}',
    'body.st-italic{font-style:italic}',
    'body.st-shadow,body.st-shadow h1,body.st-shadow h2,body.st-shadow h3,body.st-shadow b,body.st-shadow td,body.st-shadow th,body.st-shadow button{text-shadow:var(--text-shadow-override)}',
    'body.st-stroke,body.st-stroke h1,body.st-stroke h2,body.st-stroke h3,body.st-stroke b,body.st-stroke td,body.st-stroke th,body.st-stroke button{-webkit-text-stroke:var(--text-stroke-width) var(--text-stroke-color);paint-order:stroke fill}',
    '#stBtn{display:none!important}',
    '/* 已下线的悬浮「外观」入口：历史版本/内联副本可能还在注入，一律隐藏 */',
    '#stNavSetting{display:none!important}',
    'body.on-light #stBtn{background:rgba(255,255,255,.92);color:#16202e;border-color:rgba(0,0,0,.18)}',
    /* ===== 统一设置面板：视频1同款「居中浮窗 + 左浅灰导航 + 右侧白底卡片行」 ===== */
    '#stMask{position:fixed;inset:0;z-index:100002;background:rgba(15,23,42,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);display:none;align-items:center;justify-content:center;padding:24px;overflow:hidden}',
    '#stMask.open{display:flex}',
    '@keyframes fnSetIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}',
    '.fn-settings{width:min(1060px,94vw);height:min(720px,88vh);max-height:92dvh;background:#fff;color:#1f2329;border-radius:18px;box-shadow:0 28px 90px rgba(15,23,42,.35),0 0 0 1px rgba(15,23,42,.06);display:flex;overflow:hidden;text-align:left;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-size:14px;line-height:1.45;letter-spacing:0;animation:fnSetIn .18s ease;box-sizing:border-box}',
    '.fn-settings *{box-sizing:border-box}',
    '.fn-set-side{width:224px;flex:0 0 224px;background:#f2f3f5;border-right:1px solid rgba(15,23,42,.06);display:flex;flex-direction:column;padding:16px 12px 12px;gap:10px;overflow:hidden;min-height:0}',
    '.fn-set-search{position:relative;flex:0 0 auto}',
    '.fn-set-search input{width:100%;height:38px;border-radius:10px;border:1px solid rgba(15,23,42,.08)!important;background:#fff!important;padding:0 12px 0 34px!important;font-size:13px!important;color:#1f2329!important;outline:none;-webkit-appearance:none;appearance:none}',
    '.fn-set-search input:focus{border-color:#4c8df6!important;box-shadow:0 0 0 3px rgba(76,141,246,.14)}',
    '.fn-set-search svg{position:absolute;left:11px;top:50%;width:15px;height:15px;margin-top:-7.5px;opacity:.4;pointer-events:none}',
    '.fn-set-nav{flex:1;min-height:0;overflow-y:auto;margin:2px -4px 0;padding:0 4px 4px;display:flex;flex-direction:column;gap:3px}',
    '.fn-set-nav::-webkit-scrollbar{width:6px}',
    '.fn-set-nav-item{display:flex;align-items:center;gap:10px;width:100%;border:none!important;background:transparent!important;color:#2b3038!important;padding:8px 10px!important;border-radius:10px!important;font-size:13.5px!important;font-weight:500;cursor:pointer;text-align:left;transition:background .12s;line-height:1.3;box-shadow:none!important;background-image:none!important}',
    '.fn-set-nav-item:hover{background:rgba(15,23,42,.055)!important}',
    '.fn-set-nav-item.active{background:#fff!important;color:#111827!important;font-weight:600;box-shadow:0 1px 4px rgba(15,23,42,.1)!important}',
    '.fn-set-nav-item[hidden]{display:none!important}',
    '.fn-set-ico{width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;color:#fff;flex:0 0 28px;background:linear-gradient(135deg,#4c8df6,#2f6ef0);font-weight:700;line-height:1}',
    '.fn-set-ico.orange{background:linear-gradient(135deg,#ffb14a,#ff8a2a)}',
    '.fn-set-ico.purple{background:linear-gradient(135deg,#a78bfa,#7c5cf0)}',
    '.fn-set-ico.green{background:linear-gradient(135deg,#34c759,#1faa47)}',
    '.fn-set-ico.teal{background:linear-gradient(135deg,#2dd4bf,#0d9488)}',
    '.fn-set-ico.pink{background:linear-gradient(135deg,#f472b6,#db2777)}',
    '.fn-set-ico.red{background:linear-gradient(135deg,#fb7185,#e11d48)}',
    '.fn-set-ico.gray{background:linear-gradient(135deg,#9ca3af,#6b7280)}',
    '.fn-set-user{margin-top:auto;flex:0 0 auto;background:#fff;border:1px solid rgba(15,23,42,.06);border-radius:12px;padding:9px 10px;display:flex;align-items:center;gap:10px;box-shadow:0 1px 4px rgba(15,23,42,.04)}',
    '.fn-set-user img{width:34px;height:34px;border-radius:50%;object-fit:cover;background:#e9edf5;flex:0 0 34px}',
    '.fn-set-user b{display:block;font-size:12.5px;color:#1f2329;line-height:1.3}',
    '.fn-set-user span{display:block;font-size:10.5px;color:#8a9099;margin-top:1px;line-height:1.3}',
    '.fn-set-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:#fbfbfc;overflow:hidden}',
    '.fn-set-head{position:relative;height:56px;flex:0 0 56px;display:flex;align-items:center;justify-content:center;padding:0 56px}',
    '.fn-set-title{font-size:15px;font-weight:700;color:#1f2329;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.fn-set-close{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:none!important;background:transparent!important;color:#4b5563!important;font-size:22px!important;line-height:1;border-radius:8px!important;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0!important;box-shadow:none!important}',
    '.fn-set-close:hover{background:rgba(15,23,42,.07)!important;color:#111827!important}',
    '.fn-set-body{flex:1;min-height:0;overflow-y:auto;padding:4px 26px 28px;scrollbar-width:thin}',
    '.fn-set-pane{display:none}',
    '.fn-set-pane.active{display:block;animation:fnSetIn .16s ease}',
    '.fn-set-sec-title{font-size:12px;color:#8a9099;font-weight:600;margin:16px 8px 8px;letter-spacing:.2px}',
    '.fn-set-card{background:#fff;border:1px solid rgba(15,23,42,.06);border-radius:14px;box-shadow:0 1px 3px rgba(15,23,42,.04);overflow:hidden;margin-bottom:12px}',
    '.fn-set-card-pad{padding:14px 16px}',
    '.fn-set-row{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid #f0f1f4;min-height:56px}',
    '.fn-set-row:last-child{border-bottom:none}',
    '.fn-set-row-ico{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;flex:0 0 34px;background:linear-gradient(135deg,#4c8df6,#2f6ef0);font-weight:700}',
    '.fn-set-row-ico.orange{background:linear-gradient(135deg,#ffb14a,#ff8a2a)}',
    '.fn-set-row-ico.purple{background:linear-gradient(135deg,#a78bfa,#7c5cf0)}',
    '.fn-set-row-ico.green{background:linear-gradient(135deg,#34c759,#1faa47)}',
    '.fn-set-row-ico.teal{background:linear-gradient(135deg,#2dd4bf,#0d9488)}',
    '.fn-set-row-ico.pink{background:linear-gradient(135deg,#f472b6,#db2777)}',
    '.fn-set-row-ico.red{background:linear-gradient(135deg,#fb7185,#e11d48)}',
    '.fn-set-row-ico.gray{background:linear-gradient(135deg,#9ca3af,#6b7280)}',
    '.fn-set-row-main{flex:1;min-width:0}',
    '.fn-set-row-t{font-size:13.5px;font-weight:600;color:#1f2329;line-height:1.35}',
    '.fn-set-row-d{font-size:11.5px;color:#8a9099;margin-top:2px;line-height:1.5;word-break:break-word}',
    '.fn-set-row-r{display:flex;align-items:center;gap:8px;flex:0 0 auto;margin-left:auto}',
    '.fn-set-arrow{color:#b8bec7;font-size:16px;flex:0 0 auto}',
    '.fn-set-btnrow{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}',
    '.fn-settings button{font-family:inherit}',
    '.fn-settings button.ghost,.fn-settings .fn-btn{padding:8px 13px!important;font-size:12.5px!important;font-weight:600!important;border-radius:9px!important;background:#fff!important;color:#374151!important;border:1px solid #dfe3ea!important;box-shadow:none!important;background-image:none!important;line-height:1.3!important}',
    '.fn-settings button.ghost:hover,.fn-settings .fn-btn:hover{background:#f5f7fa!important;filter:none!important;color:#111827!important}',
    '.fn-settings .set-actions button:not(.ghost){padding:8px 14px!important;font-size:12.5px!important;font-weight:600!important;border-radius:9px!important;background:#2f7bf6!important;color:#fff!important;border:1px solid #2f7bf6!important;box-shadow:0 1px 3px rgba(47,123,246,.28)!important;background-image:none!important;line-height:1.3!important}',
    '.fn-settings .set-actions button:not(.ghost):hover{background:#2568dc!important;filter:none!important}',
    '.fn-settings .fn-set-row-r button:not(.ghost){padding:7px 12px!important;font-size:12px!important;font-weight:600!important;border-radius:9px!important;background:#fff!important;color:#374151!important;border:1px solid #dfe3ea!important;box-shadow:none!important;background-image:none!important;line-height:1.3!important}',
    '.fn-settings button:disabled{opacity:.45!important;cursor:not-allowed!important}',
    '.fn-settings .sw{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;color:#374151;cursor:pointer}',
    '.fn-settings .sw input{appearance:none;-webkit-appearance:none;width:40px!important;height:22px!important;border-radius:999px!important;background:#d5dae2!important;position:relative;transition:background .15s;border:none!important;padding:0!important;flex:0 0 auto;margin:0;cursor:pointer;outline:none}',
    '.fn-settings .sw input::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s}',
    '.fn-settings .sw input:checked{background:#2f7bf6!important}',
    '.fn-settings .sw input:checked::after{transform:translateX(18px)}',
    '.fn-settings .msg{font-size:12px;margin-top:8px;min-height:16px;color:#6b7280;line-height:1.6}',
    '.fn-settings .msg.ok{color:#0a8a52}',
    '.fn-settings .msg.err{color:#dc2626}',
    '.fn-settings .hint{font-size:11.5px;color:#8a9099;line-height:1.65;margin-top:6px}',
    '.fn-settings .hint code{background:#f1f3f6;padding:1px 5px;border-radius:5px;font-size:11px;color:#374151}',
    '.fn-settings input[type=password],.fn-settings input[type=text]{flex:initial!important;min-width:0!important}',
    '.fn-settings .st-btn,.fn-settings .st-toggle{font-size:12.5px!important;padding:7px 12px!important;border-radius:9px!important;border:1px solid #dfe3ea!important;background:#fff!important;color:#374151!important;background-image:none!important;box-shadow:none!important;cursor:pointer;line-height:1.3}',
    '.fn-settings .st-btn:hover,.fn-settings .st-toggle:hover{border-color:#b9c4d4!important;background:#f7f9fc!important}',
    '.fn-settings .st-btn.on,.fn-settings .st-toggle.on{border-color:#4c8df6!important;color:#2563eb!important;background:#eaf2ff!important;font-weight:600}',
    '.fn-settings input[type=text],.fn-settings input[type=password],.fn-settings input[type=number],.fn-settings input[type=date],.fn-settings input[type=search],.fn-settings select,.fn-settings textarea{border:1px solid #dfe3ea;border-radius:9px;padding:8px 10px;font-size:13px;color:#1f2329;background:#fff;outline:none;font-family:inherit;max-width:100%}',
    '.fn-settings input[type=text]:focus,.fn-settings input[type=password]:focus,.fn-settings input[type=number]:focus,.fn-settings input[type=date]:focus,.fn-settings select:focus,.fn-settings textarea:focus{border-color:#4c8df6;box-shadow:0 0 0 3px rgba(76,141,246,.13)}',
    '.fn-settings input[type=range]{accent-color:#4c8df6}',
    '.fn-settings input[type=checkbox]{accent-color:#4c8df6;width:16px;height:16px}',
    '.fn-settings .fg-bg-panel{color:#1f2329}',
    '.fn-settings .fg-type{border-color:#dfe3ea;background:#fff;color:#374151}',
    '.fn-settings .fg-type.on{border-color:#4c8df6;color:#2563eb;background:#eaf2ff}',
    '.fn-settings .fg-row,.fn-settings .fg-wall{border-color:#e7eaf0;background:#fafbfc}',
    '.fn-settings .fg-msg.ok{color:#0a8a52}',
    '.fn-settings .fg-msg.err{color:#dc2626}',
    '@media(max-width:760px){#stMask{padding:0}#setModal{padding:0}.fn-settings{width:100vw;max-width:none;height:100dvh;max-height:100dvh;border-radius:0;flex-direction:column}.fn-set-side{width:100%;flex:0 0 auto;border-right:none;border-bottom:1px solid rgba(15,23,42,.07);padding:8px 10px 6px;gap:0;overflow:visible}.fn-set-search,.fn-set-user{display:none!important}.fn-set-nav{flex:0 0 auto;flex-direction:row;overflow-x:auto;overflow-y:hidden;margin:0 -2px;padding:0 2px 4px;gap:6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.fn-set-nav::-webkit-scrollbar{display:none}.fn-set-nav-item{flex:0 0 auto;width:auto;padding:7px 10px!important;gap:6px;font-size:12.5px!important;white-space:nowrap;border:1px solid transparent!important}.fn-set-nav-item.active{border-color:rgba(15,23,42,.08)!important}.fn-set-ico{width:22px;height:22px;flex-basis:22px;border-radius:6px;font-size:11px}.fn-set-main{flex:1;width:100%;min-height:0}.fn-set-head{height:46px;flex:0 0 46px;padding:0 48px;background:#fff;border-bottom:1px solid #eef0f4}.fn-set-title{font-size:15.5px}.fn-set-close{right:8px;width:34px;height:34px;font-size:24px!important}.fn-set-body,#setModal .set-body{flex:1;min-height:0;padding:10px 12px calc(24px + env(safe-area-inset-bottom))}.fn-set-sec-title{margin:12px 4px 6px}.fn-set-row{gap:10px;padding:12px;min-height:0}.fn-set-row-ico{width:32px;height:32px;flex-basis:32px;font-size:14px}.fn-set-row-r{flex-wrap:wrap}.fn-set-card-pad{padding:12px}}',
    '/* 五页顶部导航按钮统一浅灰圆角胶囊（只匹配 goPage/toolGoPage 导航，不碰其它按钮） */',
    'button[onclick*="goPage"],button[onclick*="toolGoPage"]{',
    ' background:#d9dadc!important;background-image:none!important;color:#2b3038!important;',
    ' border:1px solid rgba(0,0,0,.06)!important;border-radius:9px!important;',
    ' padding:8px 16px!important;font-size:12.5px!important;font-weight:600!important;',
    ' box-shadow:none!important;line-height:1.3!important;white-space:nowrap!important}',
    'button[onclick*="goPage"]:hover,button[onclick*="toolGoPage"]:hover{',
    ' background:#c9cace!important;color:#1b2028!important}',
    '/* 顶部/导航区其余透明小按钮也统一成浅灰胶囊（按 id 精确匹配，不碰内容区功能按钮） */',
    '#setBtn,#themeBtn,#refreshBtn,#histToggle,#rangeApply,#rangeReset,',
    '#recManage,#recToggle,#qrBtn,#pickBtn,',
    'header button.ghost,.head-tools button.ghost,.side-head button.mini,.lan-bar button.mini,',
    '#trendControls>div:first-child button.ghost{',
    ' background:#d9dadc!important;background-image:none!important;color:#2b3038!important;',
    ' border:1px solid rgba(0,0,0,.06)!important;border-radius:9px!important;',
    ' padding:7px 14px!important;font-size:12px!important;font-weight:600!important;',
    ' box-shadow:none!important;white-space:nowrap!important}',
    '#setBtn:hover,#themeBtn:hover,#refreshBtn:hover,#histToggle:hover,#rangeApply:hover,#rangeReset:hover,',
    '#recManage:hover,#recToggle:hover,#qrBtn:hover,#pickBtn:hover,header button.ghost:hover,',
    '.head-tools button.ghost:hover,.side-head button.mini:hover,.lan-bar button.mini:hover{',
    ' background:#c9cace!important;color:#1b2028!important}',
    '/* AI 投研当前页高亮按钮（.ghost.on）也统一 */',
    'header .ghost.on,nav .ghost.on{background:#b9bec6!important;color:#1b2028!important;border-color:rgba(0,0,0,.08)!important}',
    '/* ===== 美化增强：主流网站风格 ===== */',
    'body{letter-spacing:.1px}',
    '#fnBar{border-radius:14px!important;border:1px solid rgba(128,128,128,.14)!important;box-shadow:0 4px 22px rgba(0,0,0,.10)!important;margin:8px 0 14px!important}',
    'body.on-light #fnBar{border-color:rgba(0,0,0,.07)!important;box-shadow:0 4px 18px rgba(0,0,0,.05)!important}',
    '.panel,.card{border-radius:14px!important;box-shadow:0 2px 14px rgba(0,0,0,.07)!important}',
    'body.on-light .panel,body.on-light .card{box-shadow:0 2px 12px rgba(0,0,0,.05)!important}',
    'tbody tr{transition:background .15s ease}',
    'tbody tr:hover{background:rgba(255,154,94,.07)!important}',
    '*::-webkit-scrollbar{width:9px;height:9px}',
    '*::-webkit-scrollbar-track{background:transparent}',
    '*::-webkit-scrollbar-thumb{background:rgba(128,128,128,.38);border-radius:6px;border:2px solid transparent;background-clip:content-box}',
    '*::-webkit-scrollbar-thumb:hover{background:rgba(128,128,128,.6);background-clip:content-box}',
    '.btn,.plan-btn{border-radius:9px!important;transition:transform .12s ease,filter .12s ease,box-shadow .12s ease}',
    '.btn:hover,.plan-btn:hover{transform:translateY(-1px);filter:brightness(1.06)}',
    '/* 记录列表（左栏）区块比例由 block-drag.js 分割线拖拽统一管理 */',
    '/* ===== 美化增强结束 ===== */'
  ].join('');
  document.head.appendChild(css);

  // ---------- 打包字体：@font-face 相对路径（网页版 / 安卓 file:// 通用）----------
  var BUNDLED = [
    { file: 'arial', name: 'Arial' }, { file: 'times', name: 'Times New Roman' },
    { file: 'consola', name: 'Consolas' }
  ];
  function fontBase() {
    // 网页 / 安卓都在根有 fonts/ 目录；iOS 单文件页由 build-ios 内联成 data URL（见 window.__BUNDLED_FONTS__）
    if (window.__BUNDLED_FONTS__) return ''; // 已内联 base64，无需相对路径
    var p = location.pathname || '/';
    if (p.indexOf('/tool') >= 0) return '../';   // 复盘工具在 tool/ 子目录
    if (p.indexOf('/ios/') >= 0 || location.protocol === 'file:') return '';
    return '/';
  }
  var fb = fontBase();
  var faceCss = '';
  BUNDLED.forEach(function (o) {
    var inlineUrl = window.__BUNDLED_FONTS__ && window.__BUNDLED_FONTS__[o.file];
    var url = inlineUrl ? ('url(' + inlineUrl + ')') : ('url(' + fb + 'fonts/' + o.file + '.woff2)');
    faceCss += '@font-face{font-family:"' + o.name + '";src:' + url + ' format("woff2");font-display:swap}';
  });
  var fstyle = document.createElement('style');
  fstyle.id = 'bundledFontCss'; fstyle.textContent = faceCss;
  document.head.appendChild(fstyle);
  // 把打包字体加入候选列表最前（确保字体面板能看到、可选）
  BUNDLED.forEach(function (o) { if (CN_FONTS_BUILTIN.indexOf(o.name) < 0) CN_FONTS_BUILTIN.unshift(o.name); });


/* ============================================================
   * 13.8.1 起：旧的四分类「设置」面板（外观/字体/同步/关于）整段删除。
   * 全局设置统一由 shared-settings.js 提供（与 24h 页同款五分类浮窗）；
   * 24h 页本身自带 #setModal。本文件只负责主题/字体/背景引擎 + 字体控件注入。
   * ============================================================ */
  function $(id) { return document.getElementById(id); }

  function syncUI(t) {
    // 旧面板节点已删除，这里全部容空；真正展示在 #setFontSec（注入到设置面板的 #setThemeSlot）
    var curF = t.fontFamily || '';
    var presetHtml = FONTS.map(function (o) {
      return '<button class="st-btn' + (curF === o.v ? ' on' : '') + '" data-font="' + o.n + '" data-v="' + encodeURIComponent(o.v) + '">' + o.n + '</button>';
    }).join('');
    var fh = $('stFonts');
    if (fh) {
      fh.innerHTML = presetHtml;
      if (deviceFonts) {
        var sorted = sortFonts(deviceFonts).slice(0, 60);
        function paintSmall(list) {
          if (!fh) return;
          fh.innerHTML = presetHtml + list.map(function (n) {
            var v = '"' + n + '",sans-serif';
            return '<button class="st-btn' + (curF.indexOf(n) >= 0 ? ' on' : '') + '" data-font="' + n + '" data-v="' + encodeURIComponent(v) + '">' + n + '</button>';
          }).join('');
        }
        paintSmall(sorted);
        if (!IS_MOBILE) filterUsable(sorted, paintSmall);
      }
    }
    var sh = $('stSizes');
    if (sh) {
      sh.innerHTML = SIZES.map(function (o) {
        return '<button class="st-btn' + ((t.fontSize != null ? t.fontSize : 1) === o.v ? ' on' : '') + '" data-size="' + o.v + '">' + o.n + '</button>';
      }).join('');
    }
    // 设置面板（24h 的 #setModal 或其它页 shared-settings 注入的 #stPanel）字体区
    var sp = document.getElementById('setFontSec');
    if (sp) {
      sp.querySelectorAll('[data-fontv]').forEach(function (b) { b.classList.toggle('on', decodeURIComponent(b.dataset.fontv) === (t.fontFamily || '')); });
      sp.querySelectorAll('[data-sizev]').forEach(function (b) { b.classList.toggle('on', +b.dataset.sizev === (t.fontSize != null ? t.fontSize : 1)); });
      // 设置面板阴影/描边参数同步（24h 页保留的精简控件，节点不存在时容空）
      var gv = function (id, v) { var e = $(id); if (e) e.value = v; };
      var gt = function (id, txt) { var e = $(id); if (e) e.textContent = txt; };
      var sa = t.shadowAngle != null ? t.shadowAngle : 45, sd = t.shadowDist != null ? t.shadowDist : 1;
      var sb = t.shadowBlur != null ? t.shadowBlur : 0, sal = t.shadowAlpha != null ? Math.round(t.shadowAlpha * 100) : 70;
      var sw2 = t.strokeWidth != null ? t.strokeWidth : 0.8;
      gv('setShAngle', sa); gt('setShAngleV', sa + '°');
      gv('setShDist', sd); gt('setShDistV', sd + 'px');
      gv('setShBlur', sb); gt('setShBlurV', sb + 'px');
      gv('setShAlpha', sal); gt('setShAlphaV', sal + '%');
      gv('setShColor', t.shadowColor || '#000000');
      gv('setStWidth', sw2); gt('setStWidthV', sw2 + 'px');
      gv('setStrokeColor', t.strokeColor || '#000000');
      if ($('setShadowOn')) $('setShadowOn').classList.toggle('on', !!t.shadowOn);
      if ($('setStrokeOn')) $('setStrokeOn').classList.toggle('on', !!t.strokeOn);
      if ($('setShadowCtl')) $('setShadowCtl').style.opacity = t.shadowOn ? '1' : '.45';
      if ($('setStrokeCtl')) $('setStrokeCtl').style.opacity = t.strokeOn ? '1' : '.45';
    }
    renderBlockControls(t);
  }

  window.fuyaoCloseSettings = function () {
    var m = document.getElementById('stMask');
    if (m) { m.classList.remove('open'); m.style.display = 'none'; }
    var dm = document.getElementById('setModal');
    if (dm) dm.style.display = 'none';
    document.body.style.overflow = '';
  };

  // 背景与壁纸 UI 统一由 theme-bg.js（FuyaoBg）生成；非 24h 页挂载在 shared-settings 的 #stBgMount
  if (window.FuyaoBg && $('stBgMount')) { try { window.FuyaoBg.mount($('stBgMount')); } catch (_) {} }

  function updt(fn) { var t = load(); fn(t); save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {} syncUI(t); }
  function on(id, ev, fn) { var el = $(id); if (el) el.addEventListener(ev, fn); }
  on('stShadowOn', 'click', function () { updt(function (t) { t.shadowOn = !t.shadowOn; }); });
  on('stStrokeOn', 'click', function () { updt(function (t) { t.strokeOn = !t.strokeOn; }); });
  on('stShAngle', 'input', function (e) { updt(function (t) { t.shadowAngle = +e.target.value; }); });
  on('stShDist', 'input', function (e) { updt(function (t) { t.shadowDist = +e.target.value; }); });
  on('stShBlur', 'input', function (e) { updt(function (t) { t.shadowBlur = +e.target.value; }); });
  on('stShAlpha', 'input', function (e) { updt(function (t) { t.shadowAlpha = (+e.target.value) / 100; }); });
  on('stShColor', 'input', function (e) { updt(function (t) { t.shadowColor = e.target.value; }); });
  on('stStWidth', 'input', function (e) { updt(function (t) { t.strokeWidth = +e.target.value; }); });
  on('stStrokeColor', 'input', function (e) { updt(function (t) { t.strokeColor = e.target.value; }); });

  // ---------- 字体/字号控件注入设置面板 #setThemeSlot（24h 页与其它页同一套控件） ----------
  (function injectIntoSettings() {
    if (document.getElementById('setFontSec')) return;
    var slot = document.getElementById('setThemeSlot');
    var anchor = slot || document.getElementById('secBg') || document.getElementById('themeBox');
    if (!anchor) return;
    var box = document.createElement('div');
    box.id = 'setFontSec';
    box.className = 'fn-font-inject';
    var fontBtns = FONTS.map(function (o) {
      return '<button type="button" class="st-btn" data-fontv="' + encodeURIComponent(o.v) + '">' + o.n + '</button>';
    }).join('');
    var sizeBtns = SIZES.map(function (o) {
      return '<button type="button" class="st-btn" data-sizev="' + o.v + '">' + o.n + '</button>';
    }).join('');
    box.innerHTML = [
      '<div class="fn-set-sec-title" style="margin-top:16px">字体与样式</div>',
      '<div class="fn-set-card">',
      '  <div class="fn-set-row"><div class="fn-set-row-ico purple">字</div><div class="fn-set-row-main"><div class="fn-set-row-t">字体</div><div class="fn-set-row-d">全站统一字体</div><div class="fn-set-btnrow">' + fontBtns + '</div></div></div>',
      '  <div class="fn-set-row"><div class="fn-set-row-ico">Aa</div><div class="fn-set-row-main"><div class="fn-set-row-t">字号</div><div class="fn-set-row-d">全站文字缩放比例</div><div class="fn-set-btnrow">' + sizeBtns + '</div></div></div>',
      '</div>'
    ].join('');
    if (slot) slot.appendChild(box);
    else anchor.parentNode.insertBefore(box, anchor.nextSibling);

    function onBox(e) {
      var b = e.target.closest('.st-btn'); if (!b) return;
      var t = load();
      if (b.dataset.fontv !== undefined) t.fontFamily = decodeURIComponent(b.dataset.fontv);
      else if (b.dataset.sizev !== undefined) t.fontSize = +b.dataset.sizev;
      save(t); apply(t);
      try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (e) {}
      syncUI(t);
    }
    box.addEventListener('click', onBox);
    box.addEventListener('touchend', function (e) {
      if (!e.target.closest('.st-btn')) return;
      e.preventDefault(); onBox(e);
    }, { passive: false });
  })();

  // 兼容旧主题按钮入口（连板/历史等旧页可能残留）
  (function bindLegacyThemeBtn() {
    var tb = document.getElementById('themeBtn');
    if (!tb || tb.getAttribute('data-nav-setting') === '1') return;
    tb.setAttribute('data-nav-setting', '1');
    tb.addEventListener('click', function () {
      if (window.FuyaoOpenSettings) window.FuyaoOpenSettings('appearance');
      else { var b = document.getElementById('stBtn'); if (b) b.click(); }
    });
  })();

  // ---------- 跨页同步 + 首屏应用 ----------
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || (e.key == null)) { var t = load(); apply(t); syncUI(t); }
  });
  window.addEventListener('fuyao-bg-change', function () { fixContrastByRealBg(); });
  apply(load());

  // 字体懒加载：打开设置面板时才首次检测设备字体
  var _fontsReady = false;
  window.fuyaoLoadFonts = function () {
    if (_fontsReady) return;
    _fontsReady = true;
    try { loadDeviceFonts(function () { try { syncUI(load()); } catch (_) {} }); } catch (_) {}
  };
})();