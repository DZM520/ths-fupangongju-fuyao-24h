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
  var SIZES = [{ n: '12px', v: 0.88 }, { n: '14px', v: 1 }, { n: '16px', v: 1.12 }, { n: '18px', v: 1.25 }];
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
  function fixContrastByRealBg() {
    try {
      var b = document.body;
      if (!b) return;
      var lum = lumOfColor(getComputedStyle(b).backgroundColor);
      if (lum == null) return;
      var light = lum > 0.42;
      if (b.classList.contains('on-light') === light) return;
      b.classList.toggle('on-light', light);
      var r = document.documentElement;
      r.style.setProperty('--panel', light ? 'rgba(255,255,255,.92)' : '#141d2f');
      r.style.setProperty('--panelSolid', light ? '#ffffff' : '#0e1727');
      r.style.setProperty('--text', light ? '#16202e' : '#e6edf7');
      r.style.setProperty('--dim', light ? '#4a5f78' : '#8fa3c0');
      r.style.setProperty('--line', light ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.07)');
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
  // ---------- 每块独立调节大小 ----------
  var BLOCK_SEL = '.panel,.card,.ov-box,.idx-card,.qcell,.stat-cell,.mini-list,.kline-wrap';
  function pageKeyOf() { return (location.pathname || 'page').replace(/[^\w]/g, '_'); }
  function blockKeyOf(el) {
    var sels = BLOCK_SEL.split(',');
    for (var i = 0; i < sels.length; i++) {
      if (el.matches && el.matches(sels[i])) {
        var all = document.querySelectorAll(sels[i]);
        var idx = Array.prototype.indexOf.call(all, el);
        return pageKeyOf() + '::' + sels[i] + '::' + idx;
      }
    }
    return '';
  }
  // 取本页真正可独立调节的顶层区块：排除嵌在另一个可调区块里的子块，避免 zoom 叠加放大
  function topBlocks() {
    var els = Array.prototype.slice.call(document.querySelectorAll(BLOCK_SEL));
    return els.filter(function (el) {
      var par = el.parentElement;
      while (par) {
        if (par.matches && par.matches(BLOCK_SEL)) return false;
        par = par.parentElement;
      }
      return true;
    });
  }
  function applyBlockSizes(t) {
    var m = (t && t.blockSizes) || {};
    // 绝大多数用户没有单独缩放区块：直接返回，避免每次 DOM 变化都全页 querySelector
    if (!m || !Object.keys(m).length) return;
    topBlocks().forEach(function (el) {
      var k = blockKeyOf(el), sc = m[k];
      try {
        if (sc && +sc !== 1) el.style.zoom = String(+sc);
        else el.style.removeProperty('zoom');
      } catch (_) {}
    });
  }
  function escMini(x) {
    return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function renderBlockControls(t) {
    var host = $('stBlocks'); if (!host) return;
    var m = (t && t.blockSizes) || {};
    var els = topBlocks();
    if (!els.length) { host.innerHTML = '<span style="opacity:.6;font-size:11px">本页暂无可调区块</span>'; return; }
    var html = '', seen = {};
    els.forEach(function (el, i) {
      var k = blockKeyOf(el); if (!k || seen[k]) return; seen[k] = 1;
      var h = el.querySelector('h2,h3,.nm,.k');
      var label = h ? (h.textContent || '') : '';
      label = label.trim().slice(0, 12) || ('区块' + (i + 1));
      var sc = m[k] != null ? +m[k] : 1;
      html += '<div class="st-row" style="margin-top:6px;align-items:center;gap:6px">' +
        '<span style="min-width:72px;font-size:11px;opacity:.85">' + escMini(label) + '</span>' +
        '<input type="range" data-bk="' + escMini(k) + '" min="60" max="160" step="1" value="' + Math.round(sc * 100) + '" style="flex:1">' +
        '<span class="bk-val" style="min-width:36px;text-align:right;font-size:11px">' + Math.round(sc * 100) + '%</span></div>';
    });
    html += '<div class="st-row" style="margin-top:8px"><button class="st-btn" id="stBlockReset">重置本页区块</button></div>';
    host.innerHTML = html;
  }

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
    // 字号：zoom 等比缩放（各页原字号为 px，zoom 是跨页统一缩放字号的可靠方式）
    var fs = t.fontSize != null ? t.fontSize : 1;
    b.style.zoom = (fs === 1 ? '' : String(fs));
    b.classList.toggle('bg-default', t.bgType === 'default');
    b.style.removeProperty('--bg-image'); b.style.removeProperty('--bg'); b.style.removeProperty('--bg-overlay');
    if (t.bgType === 'pure') b.style.setProperty('--bg', t.pureColor);
    else if (t.bgType === 'gradient') { b.style.setProperty('--bg', '#0b1220'); b.style.setProperty('--bg-image', t.gradient); }
    else if (t.bgType === 'image' && t.imageDataUrl) {
      b.style.setProperty('--bg', '#0b1220');
      b.style.setProperty('--bg-image', 'url("' + t.imageDataUrl + '")');
      b.style.setProperty('--bg-overlay', 'rgba(0,0,0,' + (1 - t.opacity).toFixed(2) + ')');
    }
    /* 以真正渲染出来的底色为准：壁纸缺失、图没加载出来时，配置里的亮度会说谎 */
    var realLum = lumOfColor(getComputedStyle(b).backgroundColor);
    var light = realLum != null ? realLum > 0.42 : (bgLum(t) > 0.42);
    b.classList.toggle('on-light', light);
    /* 自适应适宜：底色一换，面板/文字/分隔线整组跟着调到看得清的档位，
       浅底不会再顶着浅色字，深底也不会出现白得刺眼的面板 */
    root.style.setProperty('--panel', light ? 'rgba(255,255,255,.92)' : '#141d2f');
    root.style.setProperty('--panelSolid', light ? '#ffffff' : '#0e1727');
    root.style.setProperty('--text', light ? '#16202e' : '#e6edf7');
    root.style.setProperty('--dim', light ? '#4a5f78' : '#8fa3c0');
    root.style.setProperty('--line', light ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.07)');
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
    '#stMask{position:fixed;inset:0;z-index:100002;background:rgba(3,8,16,.6);display:none;align-items:stretch;justify-content:flex-end;padding:0;overflow:hidden}',
    '#stMask.open{display:flex}',
    '@keyframes stSlide{from{transform:translateX(100%)}to{transform:translateX(0)}}',
'/* 统一设置面板：与24h记录设置页同款 */',
'body.on-light #stPanel h3{background:#eef3f9!important;color:#16202e!important;border-bottom-color:rgba(0,0,0,.06)!important}',
'#stPanel h3{padding:14px 16px!important;font-size:15px!important;font-weight:700!important}',

    '#stPanel{width:min(94vw,420px);max-width:none;height:100%;max-height:100dvh;overflow-y:auto;background:#141d2f;color:#e6edf7;',
    ' border-radius:20px 0 0 20px;padding:0 12px 22px;box-shadow:-8px 0 40px rgba(0,0,0,.5);animation:none}',
    '@media(max-width:760px){#stPanel{width:100vw;max-width:100vw;border-radius:0!important}}',
    '#stPanel .st-btn{font-size:12.5px;padding:8px 13px}',
    'body.on-light #stPanel{background:#eef3f9;color:#16202e}',
    '#stPanel h3{position:static;font-size:13px;position:sticky;top:0;z-index:2;margin:0 -12px 14px;padding:14px 16px;background:#141d2f;border-bottom:1px solid rgba(255,255,255,.09);display:flex;justify-content:space-between;align-items:center}',
    '#stPanel .st-close{background:rgba(127,127,127,.12);border:1px solid rgba(128,128,128,.28);color:inherit;font-size:12px;cursor:pointer;padding:6px 13px;border-radius:999px}',
    '#stPanel .st-sec{margin-bottom:12px}',
    '/* ===== 树状折叠设置面板 ===== */',
    '#stPanel .st-tree{margin:0 0 4px}',
    '#stPanel .st-flat{border:1px solid rgba(128,128,128,.24);border-radius:14px;margin-bottom:8px;background:rgba(255,255,255,.05);overflow:hidden}',
    '#stPanel .st-flat:has(.st-body:empty){display:none}',
    'body.on-light #stPanel .st-flat{background:#fff;border-color:rgba(0,0,0,.08)}',
    '#stPanel .st-flat-title{padding:12px 14px;font-size:13px;font-weight:600;cursor:default;user-select:none}',
    '#stPanel .st-flat .st-body{padding:0 14px 12px 14px}',
    '#stPanel .st-node{border:1px solid rgba(128,128,128,.24);border-radius:14px;margin-bottom:8px;background:rgba(255,255,255,.05);overflow:hidden}',
    'body.on-light #stPanel .st-node{background:#fff;border-color:rgba(0,0,0,.08)}',
    '#stPanel .st-node>summary{padding:12px 14px;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:7px;user-select:none;list-style:none}',
    '#stPanel .st-node>summary::-webkit-details-marker{display:none}',
    '#stPanel .st-node>summary::before{content:"";display:none}',
    '#stPanel .st-node>summary::after{content:"›";margin-left:auto;font-size:15px;line-height:1;opacity:.45;transition:transform .18s;display:inline-block}',
    '#stPanel .st-node[open]>summary::after{transform:rotate(90deg)}',
    '#stPanel .st-node>summary::marker{content:""}',
    '#stPanel .st-body{padding:1px 11px 10px 11px}',
    '#stPanel .st-subbranch{border-left:2px solid rgba(255,154,94,.35);margin:5px 0 5px 3px;padding-left:8px;background:transparent;border-top:none;border-right:none;border-bottom:none}',
    '#stPanel .st-subbranch>summary{padding:6px 3px;font-size:11.5px;font-weight:500}',
    '#stPanel .st-colorrow{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:6px 0 2px}',
    '#stPanel .st-wheel{width:36px;height:36px;padding:0;border:1px solid rgba(128,128,128,.5);border-radius:50%;cursor:pointer;background:none;overflow:hidden;flex:0 0 auto}',
    '#stPanel .st-wheel::-webkit-color-swatch-wrapper{padding:2px}',
    '#stPanel .st-wheel::-webkit-color-swatch{border:none;border-radius:50%}',
    '#stPanel .st-wheel::-moz-color-swatch{border:none;border-radius:50%}',
    '#stPanel .st-hex{font-family:monospace;font-size:11px;opacity:.8}',

    '#stPanel .st-label{font-size:11.5px;opacity:.7;margin-bottom:7px}',
    '#stPanel .st-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center}',
    '#stPanel .st-dot{width:26px;height:26px;border-radius:50%;border:2px solid transparent;cursor:pointer;box-sizing:border-box}',
    '#stPanel .st-dot.on{border-color:#fff;box-shadow:0 0 0 2px rgba(255,154,94,.7)}',
    'body.on-light #stPanel .st-dot.on{border-color:#16202e;box-shadow:0 0 0 2px rgba(2,136,209,.6)}',
    '/* 外观面板所有按钮：统一朴素样式，不吃页面全局蓝色渐变 */',
    '.st-btn,.st-toggle{font-size:12px!important;padding:7px 12px!important;border-radius:8px!important;',
    ' border:1px solid rgba(128,128,128,.45)!important;background:rgba(128,128,128,.1)!important;',
    ' color:inherit!important;background-image:none!important;box-shadow:none!important;cursor:pointer}',
    '.st-btn:hover,.st-toggle:hover{border-color:rgba(128,128,128,.7)!important;background:rgba(128,128,128,.18)!important}',
    '.st-btn.on,.st-toggle.on{border-color:#ff9a5e!important;color:#ff9a5e!important;background:rgba(255,154,94,.14)!important}',
    'body.on-light .st-btn,body.on-light .st-toggle{color:#16202e!important;border-color:rgba(0,0,0,.2)!important;background:rgba(0,0,0,.04)!important}',
    '#stPanel input[type=range]{width:100%;accent-color:#ff9a5e}',
    '#stPanel .st-file{display:inline-block;font-size:11.5px;padding:7px 11px;border-radius:8px;',
    ' border:1px dashed rgba(128,128,128,.5);cursor:pointer}',
    '/* 字体列表：限定高度 + 可上下滑动 */',
    '#setDeviceFonts,#stFonts{max-height:230px;overflow-y:auto;overflow-x:hidden;padding:6px 8px;gap:8px;',
    ' border:1px solid rgba(128,128,128,.2);border-radius:8px;background:rgba(0,0,0,.12)}',
    'body.on-light #setDeviceFonts,body.on-light #stFonts{background:rgba(0,0,0,.03);border-color:rgba(0,0,0,.1)}',
    '#setDeviceFonts::-webkit-scrollbar,#stFonts::-webkit-scrollbar{width:6px}',
    '#setDeviceFonts::-webkit-scrollbar-thumb,#stFonts::-webkit-scrollbar-thumb{background:rgba(128,128,128,.4);border-radius:3px}',
    '#stPanel .st-toggle{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;',
    ' padding:6px 11px;border-radius:8px;border:1px solid rgba(128,128,128,.35);background:rgba(128,128,128,.08)}',
    '#stPanel .st-toggle.on{border-color:#ff9a5e;color:#ff9a5e;background:rgba(255,154,94,.12)}',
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

  // ---------- 注入 HTML ----------
  var btn = document.createElement('button');
  btn.id = 'stBtn'; btn.title = '外观设置'; btn.textContent = ''; btn.style.display = 'none';
  var mask = document.createElement('div');
  mask.id = 'stMask';
  mask.innerHTML = [
    '<div id="stPanel">',
    '  <h3>设置<button class="st-close" id="stClose">返回</button></h3>',
    '  <div class="st-tree">',
    '  <details class="st-branch st-node"><summary class="st-sum">外观</summary><div class="st-body">',
    '    <details class="st-subbranch st-node"><summary class="st-sum">背景</summary><div class="st-body">',
    '      <div class="st-sec"><div class="st-row" id="stBgTypes">',
    '        <button class="st-btn" data-bg="default">默认</button>',
    '        <button class="st-btn" data-bg="pure">纯色</button>',
    '        <button class="st-btn" data-bg="gradient">渐变</button>',
    '        <button class="st-btn" data-bg="image">壁纸</button>',
    '      </div></div>',
    '      <div class="st-sec" id="stPureSec"><div class="st-label">纯色</div><div class="st-row" id="stPures"></div>',
    '        <div class="st-colorrow"><span class="st-label">纯色自定义</span><input type="color" class="st-wheel" id="stPureWheel" value="#16213e"><span class="st-hex" id="stPureHex">#16213e</span></div>',
    '      </div>',
    '      <div class="st-sec" id="stGradSec"><div class="st-label">渐变</div><div class="st-row" id="stGrads"></div>',
    '        <div class="st-colorrow"><span class="st-label">渐变自定义</span>',
    '          <input type="color" class="st-wheel" id="stGradA" value="#ffecd2" title="起始色">',
    '          <input type="color" class="st-wheel" id="stGradB" value="#fcb69f" title="结束色">',
    '        </div>',
    '      </div>',
    '    </div></details>',
    '    <details class="st-subbranch st-node"><summary class="st-sum">自定义壁纸</summary><div class="st-body">',
    '      <div class="st-sec" id="stImgSec">',
    '        <label class="st-file">选择图片<input type="file" id="stFile" accept="image/*" style="display:none"></label>',
    '        <div style="margin-top:9px" id="stOpWrap"><div class="st-label">遮罩浓度 <span id="stOpVal">70%</span></div>',
    '          <input type="range" id="stOp" min="0" max="100" value="70"></div>',
    '      </div>',
    '    </div></details>',
    '  </div></details>',
    '  <details class="st-branch st-node"><summary class="st-sum">字体与样式</summary><div class="st-body">',
    '    <details class="st-subbranch st-node"><summary class="st-sum">字体</summary><div class="st-body">',
    '      <div class="st-sec"><div class="st-row" id="stFonts"></div></div></div></details>',
    '    <details class="st-subbranch st-node"><summary class="st-sum">字号</summary><div class="st-body">',
    '      <div class="st-sec"><div class="st-row" id="stSizes"></div></div></div></details>',
    '    <details class="st-subbranch st-node"><summary class="st-sum">区块大小</summary><div class="st-body">',
    '      <div class="st-sec"><div id="stBlocks"></div></div></div></details>',
    '  </div></details>',
    '  <div class="st-flat"><div class="st-flat-title">数据同步</div><div class="st-body" id="stBizBody"></div></div>',
    '  <div class="st-flat"><div class="st-flat-title">关于</div><div class="st-body">',
    '    <div class="st-sec" id="stBizSec" style="display:none"></div>',
    '    <div class="st-sec"><div class="st-label">版本更新</div><div class="st-row"><button class="st-btn" id="stCheckUpdate">检查更新</button><span class="st-label" id="stVerMsg">当前 v…</span></div></div>',
    '  </div></div>',
    '  </div>',
    '</div>'
  ].join('');
  document.body.appendChild(btn);
  document.body.appendChild(mask);
  // 精简：隐藏文字阴影/描边设置（DOM保留以确保事件绑定不报错）
  try {
    document.querySelectorAll('#stPanel .st-sec').forEach(function(sec){
      if (sec.querySelector('#stShadowOn') || sec.querySelector('#stStrokeOn')) sec.style.display='none';
    });
    document.querySelectorAll('details').forEach(function(d){
      var sm=d.querySelector('summary');
      if (sm && (sm.textContent.indexOf('文字阴影')>=0 || sm.textContent.indexOf('文字描边')>=0)) d.style.display='none';
    });
  } catch(_) {}

  function $(id) { return document.getElementById(id); }
  function syncUI(t) {
    $('stPures').innerHTML = PURES.map(function (c) {
      return '<div class="st-dot' + (c === t.pureColor ? ' on' : '') + '" data-p="' + c + '" style="background:' + c + '"></div>';
    }).join('');
    $('stGrads').innerHTML = GRADS.map(function (g, i) {
      return '<div class="st-dot' + (g === t.gradient ? ' on' : '') + '" data-g="' + i + '" style="background:' + g + '"></div>';
    }).join('');
    document.querySelectorAll('#stBgTypes .st-btn').forEach(function (b) {
      b.classList.toggle('on', b.dataset.bg === t.bgType);
    });
    $('stPureSec').style.display = t.bgType === 'pure' ? '' : 'none';
    $('stGradSec').style.display = t.bgType === 'gradient' ? '' : 'none';
    $('stImgSec').style.display = '';
    $('stOpWrap').style.display = t.bgType === 'image' ? '' : 'none';
    $('stOp').value = Math.round((t.opacity != null ? t.opacity : 0.7) * 100);
    $('stOpVal').textContent = $('stOp').value + '%';
    // 字体/字号/阴影/粗体
      var curF = t.fontFamily || '';
    var presetHtml = FONTS.map(function (o) {
      return '<button class="st-btn' + (curF === o.v ? ' on' : '') + '" data-font="' + o.n + '" data-v="' + encodeURIComponent(o.v) + '">' + o.n + '</button>';
    }).join('');
    $('stFonts').innerHTML = presetHtml;
    // 设备字体：先渲染，异步检测后隐藏不可用的
    if (deviceFonts) {
      var sorted = sortFonts(deviceFonts).slice(0, 60);
      function paintSmall(list) {
        $('stFonts').innerHTML = presetHtml + list.map(function (n) {
          var v = '"' + n + '",sans-serif';
          return '<button class="st-btn' + (curF.indexOf(n) >= 0 ? ' on' : '') + '" data-font="' + n + '" data-v="' + encodeURIComponent(v) + '">' + n + '</button>';
        }).join('');
      }
      paintSmall(sorted);
      // 桌面端才做严格过滤（剔除注册表里的大量别名）；
      // 移动端原生 getFonts() 返回的是系统真实字体文件，不过滤，全部保留，避免字体太少
      if (!IS_MOBILE) filterUsable(sorted, paintSmall);
    }
    $('stSizes').innerHTML = SIZES.map(function (o) {
      return '<button class="st-btn' + ((t.fontSize != null ? t.fontSize : 1) === o.v ? ' on' : '') + '" data-size="' + o.v + '">' + o.n + '</button>';
    }).join('');
    // 阴影/描边参数控件同步
    var sv = function (id, v) { var e = $(id); if (e) e.value = v; };
    var st = function (id, txt) { var e = $(id); if (e) e.textContent = txt; };
    sv('stShAngle', t.shadowAngle != null ? t.shadowAngle : 45); st('stShAngleV', (t.shadowAngle != null ? t.shadowAngle : 45) + '°');
    sv('stShDist', t.shadowDist != null ? t.shadowDist : 1); st('stShDistV', (t.shadowDist != null ? t.shadowDist : 1) + 'px');
    sv('stShBlur', t.shadowBlur != null ? t.shadowBlur : 0); st('stShBlurV', (t.shadowBlur != null ? t.shadowBlur : 0) + 'px');
    var alpha = t.shadowAlpha != null ? Math.round(t.shadowAlpha * 100) : 70;
    sv('stShAlpha', alpha); st('stShAlphaV', alpha + '%');
    sv('stShColor', t.shadowColor || '#000000');
    sv('stStWidth', t.strokeWidth != null ? t.strokeWidth : 0.8); st('stStWidthV', (t.strokeWidth != null ? t.strokeWidth : 0.8) + 'px');
    sv('stStrokeColor', t.strokeColor || '#000000');
    /* 文字阴影/描边控件已从面板里精简掉，元素可能不存在：这里必须容空，
       否则任何 storage 事件（多页常驻时很频繁）都会抛错刷屏 */
    var shOn = $('stShadowOn'), skOn = $('stStrokeOn'), shCtl = $('stShadowCtl'), skCtl = $('stStrokeCtl');
    if (shOn) shOn.classList.toggle('on', !!t.shadowOn);
    if (skOn) skOn.classList.toggle('on', !!t.strokeOn);
    if (shCtl) shCtl.style.opacity = t.shadowOn ? '1' : '.45';
    if (skCtl) skCtl.style.opacity = t.strokeOn ? '1' : '.45';
    // 同步「设置」面板里的字体区（24h 记录页右上角设置 → 外观）
    var sp = document.getElementById('setFontSec');
    if (sp) {
      sp.querySelectorAll('[data-fontv]').forEach(function (b) { b.classList.toggle('on', decodeURIComponent(b.dataset.fontv) === (t.fontFamily || '')); });
      sp.querySelectorAll('[data-sizev]').forEach(function (b) { b.classList.toggle('on', +b.dataset.sizev === (t.fontSize != null ? t.fontSize : 1)); });
      // 设置面板阴影/描边参数同步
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

  // ---------- 事件 ----------
  (function bindBlockControls() {
    var host = $('stBlocks'); if (!host) return;
    host.addEventListener('input', function (e) {
      var r = e.target.closest('input[data-bk]'); if (!r) return;
      var k = r.getAttribute('data-bk'), v = (+r.value) / 100;
      var t = load(); if (!t.blockSizes) t.blockSizes = {};
      t.blockSizes[k] = v; save(t); applyBlockSizes(t);
      var sp = r.parentNode.querySelector('.bk-val'); if (sp) sp.textContent = Math.round(v * 100) + '%';
      // 区块大小按页独立，无需跨页同步；不 dispatch 以免重绘滑块打断拖动
    });
    host.addEventListener('click', function (e) {
      if (!e.target.closest('#stBlockReset')) return;
      var t = load(), pk = pageKeyOf() + '::';
      if (t.blockSizes) Object.keys(t.blockSizes).forEach(function (k) { if (k.indexOf(pk) === 0) delete t.blockSizes[k]; });
      save(t); apply(t); syncUI(t);
    });
  })();
  /* 关闭统一走 closeSt()：openSettings 用 inline display:flex 打开，
     只移除 .open 类清不掉 inline style，面板会关不掉（历史 bug）。 */
  function closeSt() {
    mask.classList.remove('open');
    mask.style.display = 'none';
    document.body.style.overflow = '';
  }
  window.fuyaoCloseSettings = closeSt;
  btn.addEventListener('click', function () { if (window.fuyaoLoadFonts) window.fuyaoLoadFonts(); syncUI(load()); mask.classList.add('open'); mask.style.display = 'flex'; document.body.style.overflow = 'hidden'; });
  $('stClose').addEventListener('click', closeSt);
  mask.addEventListener('click', function (e) { if (e.target === mask) closeSt(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mask.classList.contains('open')) closeSt(); });

  document.querySelectorAll('#stBgTypes .st-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = load(); t.bgType = b.dataset.bg; save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
      syncUI(t);
    });
  });
  $('stPures').addEventListener('click', function (e) {
    var d = e.target.closest('.st-dot'); if (!d) return;
    var t = load(); t.pureColor = d.dataset.p; t.bgType = 'pure'; save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
    syncUI(t);
  });
  $('stGrads').addEventListener('click', function (e) {
    var d = e.target.closest('.st-dot'); if (!d) return;
    var t = load(); t.gradient = GRADS[+d.dataset.g]; t.bgType = 'gradient'; save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
    syncUI(t);
  });

  /* 取色器轮盘：纯色 / 渐变自定义 */
  function __refreshWheels(){
    var t=load();
    var pw=document.getElementById('stPureWheel');
    if(pw){ var v=t.pureColor||'#16213e'; pw.value=/^#[0-9a-f]{6}$/i.test(v)?v:'#16213e';
      var hex=document.getElementById('stPureHex'); if(hex) hex.textContent=pw.value; }
    var a=document.getElementById('stGradA'), b=document.getElementById('stGradB');
    if(a&&b){ var m=/linear-gradient\([^,]+,\s*(#[0-9a-f]{6})[^#]*(#[0-9a-f]{6})/i.exec(t.gradient||'');
      if(m){a.value=m[1];b.value=m[2];} }
  }
  (function bindWheels(){
    var pw=document.getElementById('stPureWheel');
    if(pw){ pw.addEventListener('input',function(){
      var hex=document.getElementById('stPureHex'); if(hex) hex.textContent=pw.value;
      var t=load(); t.pureColor=pw.value; t.bgType='pure'; save(t); apply(t);
      try{window.dispatchEvent(new StorageEvent('storage',{key:KEY}));}catch(_){} syncUI(t);
    }); }
    var a=document.getElementById('stGradA'), b=document.getElementById('stGradB');
    if(a&&b){
      function upd(){
        var t=load(); t.gradient='linear-gradient(135deg,'+a.value+' 0%,'+b.value+' 100%)'; t.bgType='gradient';
        save(t); apply(t); try{window.dispatchEvent(new StorageEvent('storage',{key:KEY}));}catch(_){} syncUI(t);
      }
      a.addEventListener('input',upd); b.addEventListener('input',upd);
    }
    __refreshWheels();
    document.addEventListener('storage',function(e){ if(!e.key||e.key===KEY) __refreshWheels(); });
  })();


  /* 云同步分区归入「数据同步」分支（shared-sync.js 异步注入 syncSec） */
  (function placeSync(){
    var host=document.getElementById('stBizBody'); if(!host) return;
    var mo=new MutationObserver(function(){
      var sec=document.getElementById('syncSec');
      if(sec && sec.parentNode!==host){ host.appendChild(sec); mo.disconnect(); }
    });
    mo.observe(document.body,{childList:true,subtree:true});
    setTimeout(function(){mo.disconnect();},8000);
  })();

  $('stOp').addEventListener('input', function (e) {
    $('stOpVal').textContent = e.target.value + '%';
    var t = load(); t.opacity = (+e.target.value) / 100; save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
  });
  function onStFont(e) {
    var b = e.target.closest('.st-btn'); if (!b) return;
    var t = load(); t.fontFamily = decodeURIComponent(b.dataset.v); save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
    syncUI(t);
  }
  if ($('stFonts')) {
    $('stFonts').addEventListener('click', onStFont);
    $('stFonts').addEventListener('touchend', function (e) { e.preventDefault(); onStFont(e); }, { passive: false });
  }
  if ($('stSizes')) $('stSizes').addEventListener('click', function (e) {
    var b = e.target.closest('.st-btn'); if (!b) return;
    var t = load(); t.fontSize = +b.dataset.size; save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
    syncUI(t);
  });
  function updt(fn) { var t = load(); fn(t); save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {} syncUI(t); }
  /* 面板在部分页面是精简版，节点可能不存在；缺节点就跳过，别让整段初始化中断 */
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
  $('stFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var MAX = 1920, w = img.width, h = img.height;
        if (w > MAX || h > MAX) { var r = Math.min(MAX / w, MAX / h); w = Math.round(w * r); h = Math.round(h * r); }
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        var t = load();
        try {
          var s1 = document.createElement('canvas'); s1.width = 1; s1.height = 1;
          var sx = s1.getContext('2d'); sx.drawImage(img, 0, 0, 1, 1);
          var px = sx.getImageData(0, 0, 1, 1).data;
          t._imgLum = (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 255;
        } catch (_) { t._imgLum = 0.5; }
        t.imageDataUrl = c.toDataURL('image/jpeg', 0.82);
        t.bgType = 'image';
        save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {}
        syncUI(t);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  });

  // ---------- 把字体控件也注入「24h 记录」页右上角的「设置」面板外观区 ----------
  (function injectIntoSettings() {
    var anchor = document.getElementById('secWall'); // dashboard 设置面板里「自定义壁纸」区
    if (!anchor || document.getElementById('setFontSec')) return;
    var box = document.createElement('div');
    box.id = 'setFontSec';
    box.className = 'ht-node';
    box.style.cssText = 'margin-top:10px';
    var fontBtns = FONTS.map(function (o) {
      return '<button class="st-btn" data-fontv="' + encodeURIComponent(o.v) + '">' + o.n + '</button>';
    }).join('');
    var sizeBtns = SIZES.map(function (o) {
      return '<button class="st-btn" data-sizev="' + o.v + '">' + o.n + '</button>';
    }).join('');
    box.innerHTML = [
      '<details><summary>字体与样式</summary><div class="ht-body">',
      '<details><summary>字体</summary><div class="ht-body">',
      '  <div class="st-row" style="display:flex;flex-wrap:wrap;gap:6px">' + fontBtns + '</div>',
      '</div></details>',
      '<details><summary>字号</summary><div class="ht-body">',
      '  <div class="st-row" style="display:flex;flex-wrap:wrap;gap:6px">' + sizeBtns + '</div>',
      '</div></details>',
      '</div></details>'
    ].join('');
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    // 异步读取设备本地字体，渲染到「字体」子树
    function renderFonts(names) {
      var host = document.getElementById('setDeviceFonts');
      if (!host) return;
      var cur = (load().fontFamily || '');
      // 中文字体排前面，英文其后，各自按名称排序
      names = sortFonts(names);
      var srcName = fontSource === 'native' ? ' · 设备全部' : fontSource === 'system' ? ' · 系统全部' : fontSource === 'api' ? ' · 已授权' : fontSource === 'canvas' ? ' · 探测' : ' · 候选';
      function paint(list, detecting) {
        host.innerHTML = list.map(function (n) {
          var v = '"' + n + '",sans-serif';
          var on = cur.indexOf(n) >= 0 ? ' on' : '';
          return '<button class="st-btn' + on + '" data-fontv="' + encodeURIComponent(v) + '">' + n + '</button>';
        }).join('');
        var lbl = document.getElementById('fontSrcLbl');
        if (lbl) lbl.textContent = '（' + list.length + ' 个' + srcName + (detecting ? ' · 检测中…' : ' · 已验证') + '）';
      }
      paint(names, true);
      // 异步检测：无法应用的字体自动隐藏——但仅桌面端需要（注册表别名多）。
      // 移动端原生读到的都是真实字体，全部保留，否则手机上只剩十几个太少。
      if (!IS_MOBILE) filterUsable(names, function (usable) { paint(usable, false); });
      else lblSafe(false);
      function lblSafe(detecting) {
        var l = document.getElementById('fontSrcLbl');
        if (l) l.textContent = '（' + names.length + ' 个' + srcName + ' · 已验证）';
      }
    }
    loadDeviceFonts(renderFonts);
    var reloadBtn = document.getElementById('reloadFontsBtn');
    if (reloadBtn) reloadBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      loadDeviceFonts(function (names) { renderFonts(names); syncUI(load()); }, true);
    });
    function commit2() {
      var t = load(); save(t); apply(t);
      try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (e) {}
      syncUI(t);
    }
    // 设置面板阴影/描边参数事件
    var up2 = function (fn) { var t = load(); fn(t); save(t); apply(t); try { window.dispatchEvent(new StorageEvent('storage', { key: KEY })); } catch (_) {} syncUI(t); };
    var bind = function (id, ev, fn) { var e = $(id); if (e) e.addEventListener(ev, fn); };
    bind('setShadowOn', 'click', function () { up2(function (t) { t.shadowOn = !t.shadowOn; }); });
    bind('setStrokeOn', 'click', function () { up2(function (t) { t.strokeOn = !t.strokeOn; }); });
    bind('setShAngle', 'input', function (e) { up2(function (t) { t.shadowAngle = +e.target.value; }); });
    bind('setShDist', 'input', function (e) { up2(function (t) { t.shadowDist = +e.target.value; }); });
    bind('setShBlur', 'input', function (e) { up2(function (t) { t.shadowBlur = +e.target.value; }); });
    bind('setShAlpha', 'input', function (e) { up2(function (t) { t.shadowAlpha = (+e.target.value) / 100; }); });
    bind('setShColor', 'input', function (e) { up2(function (t) { t.shadowColor = e.target.value; }); });
    bind('setStWidth', 'input', function (e) { up2(function (t) { t.strokeWidth = +e.target.value; }); });
    bind('setStrokeColor', 'input', function (e) { up2(function (t) { t.strokeColor = e.target.value; }); });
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
      if (!e.target.closest('.st-btn')) return; // 滑块/颜色控件不拦截默认行为
      e.preventDefault(); onBox(e);
    }, { passive: false });
  })();


  // ---------- 顶部统一「设置」入口 ----------
  // 悬浮「外观」快捷钮已下线：它 z-index 100003 高于设置遮罩 100002，
  // 会浮在设置面板（数据同步区）上面；且注入晚于 shared-nav 的清理窗口时会残留。
  // 入口统一走导航条「设置」，这里只保留连板页旧 themeBtn 的复用绑定。
  (function bindLegacyThemeBtn() {
    var tb = document.getElementById('themeBtn');
    if (!tb || tb.getAttribute('data-nav-setting') === '1') return;
    tb.setAttribute('data-nav-setting', '1');
    tb.addEventListener('click', function () {
      var st = document.getElementById('stBtn'); if (st) st.click();
    });
  })();

  // ---------- 跨页同步 + 首屏应用 ----------
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || (e.key == null)) { var t = load(); apply(t); syncUI(t); }
  });
  apply(load());
  // 动态渲染的区块出现后自动套用已保存的缩放（榜单表格/查询结果等）
  try {
    var bsTimer = null;
    new MutationObserver(function () {
      clearTimeout(bsTimer);
      bsTimer = setTimeout(function () { applyBlockSizes(load()); }, 250);
    }).observe(document.body, { childList: true, subtree: true });
  } catch (_) {}
  // 后台预读设备字体并刷新两个面板的字体列表
    // 字体懒加载：首屏不检测（几百个字体逐个加载会卡顿），打开设置面板时才加载一次
  var _fontsReady = false;
  window.fuyaoLoadFonts = function () {
    if (_fontsReady) return;
    _fontsReady = true;
    try { loadDeviceFonts(function () { try { syncUI(load()); } catch (_) {} }); } catch (_) {}
  };
  // 统一设置面板：版本更新（与 dashboard 共用公网版本清单）
  (function () {
    var APP_VERSION = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '9.9.13.6';
    var VERSION_URL = window.__FUYAO_VERSION_URL__ || 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/version.js';
    var DOWNLOAD_URL = 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/';
    function cmp(a, b) {
      var x = String(a || '').split('.'), y = String(b || '').split('.'), n = Math.max(x.length, y.length);
      for (var i = 0; i < n; i++) {
        var p = parseInt(x[i], 10) || 0, q = parseInt(y[i], 10) || 0;
        if (p > q) return 1; if (p < q) return -1;
      }
      return 0;
    }
    setTimeout(function () {
      var btn = document.getElementById('stCheckUpdate');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var e = document.getElementById('stVerMsg');
        if (e) e.textContent = '正在检查…';
        var done = false;
        var timer = setTimeout(function () { if (!done) { done = true; if (e) e.textContent = '检查超时，请稍后重试'; } }, 8000);
        var sc = document.createElement('script');
        sc.src = VERSION_URL + (VERSION_URL.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
        sc.onload = function () {
          clearTimeout(timer); if (done) return; done = true;
          var v = window.FuyaoVersion;
          if (sc.parentNode) sc.parentNode.removeChild(sc);
          if (!v || !v.version) { if (e) e.textContent = '检查失败，请稍后重试'; return; }
          if (cmp(v.version, APP_VERSION) > 0) {
            if (e) e.textContent = '发现新版本 v' + v.version + ' · 点击下载';
            btn.textContent = '前往下载';
            btn.onclick = function () { try { window.open(DOWNLOAD_URL, '_blank', 'noopener'); } catch (err) { location.href = DOWNLOAD_URL; } };
          } else if (e) e.textContent = '当前 v' + APP_VERSION + ' · 已是最新';
        };
        sc.onerror = function () {
          clearTimeout(timer); if (done) return; done = true;
          if (sc.parentNode) sc.parentNode.removeChild(sc);
          if (e) e.textContent = '检查失败，请稍后重试';
        };
        document.head.appendChild(sc);
      });
    }, 0);
  })();
})();


