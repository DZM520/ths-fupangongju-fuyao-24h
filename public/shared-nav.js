/* ============================================================
 * shared-nav.js — 全站统一顶部导航 + 统一设置入口
 * 用法：各页在 body 收尾前引入 shared-nav.js（相对路径，App/iOS 内联）
 *       （App/iOS 内联，见 build-ios.py / sync-assets.py）
 *
 * 设计原则（统一版）：
 *   · 一条导航条，品牌 + 页面胶囊 + 设置，全部靠左
 *   · 当前页高亮，不重复渲染每页各自的导航按钮
 *   · 设置只有一个入口 → 统一设置面板（外观 + 功能说明 + 免责）
 * ============================================================ */
(function () {
  'use strict';
  if (window.__FUYAO_NAV__) return;
  window.__FUYAO_NAV__ = 1;

  /* 全站区块拖拽尺寸单源模块：同步注入，保证各页主题脚本执行前已就绪 */
  (function () {
    try {
      if (window.FuyaoBlockResize) return;
      var p = location.pathname || '';
      var local = location.protocol === 'file:' || /\/ios\//.test(p);
      var up = false;
      if (local) {
        if (/\/$/.test(p) && p !== '/') up = true;
        else if (/\/tool\/[^/]*$/.test(p)) up = true;
      }
      var src = local ? ((up ? '../' : '') + 'block-drag.js') : '/block-drag.js';
      if (document.readyState === 'loading' && document.write) {
        document.write('<script src="' + src + '"><\/script>');
      } else {
        var sc = document.createElement('script');
        sc.src = src;
        document.head.appendChild(sc);
      }
    } catch (e) {}
  })();

  /* ---------- 嵌入模式：页面被父文档用 iframe 常驻 ----------
     父文档负责切页，这里只做三件事：
       1) 导航条保留占位（几何不变）但不可见、不可点；
       2) 页面里任何 goPage / navTo 一律转发给父文档，绝不自己跳转；
       3) 不让 iframe 内部再起一套 SPA。 */
  var FN_EMBED = false;
  try {
    if (window.parent && window.parent !== window) {
      var fpd = window.parent.document;
      FN_EMBED = !!(fpd && fpd.getElementById('fnFrameCss'));
    }
  } catch (e) { FN_EMBED = false; }
  if (!FN_EMBED && /[?&]fnEmbed=1\b/.test(location.search)) FN_EMBED = true;
  if (FN_EMBED) {
    window.__fnEmbed = 1;
    try { document.documentElement.setAttribute('data-fn-embed', '1'); } catch (e) {}
    var fnFwd = function (p) {
      try { window.parent.postMessage({ fnNav: p }, '*'); } catch (e) {}
    };
    try {
      /* 页面脚本会重新赋值 window.goPage，这里用存取器吃掉，读取永远是转发器 */
      Object.defineProperty(window, 'goPage', {
        configurable: true,
        get: function () { return fnFwd; },
        set: function () {}
      });
    } catch (e) { window.goPage = fnFwd; }
    window.__fuyaoSpaGo = function () { return false; };
    window.__fuyaoWrapGo = function () { return fnFwd; };
    window.addEventListener('message', function (ev) {
      var d = ev && ev.data;
      if (!d) return;
      if (d.fnShow) { try { window.dispatchEvent(new Event('fn:pageshow')); } catch (e) {} }
      /* 父文档把「设置」转发过来：面板开在当前这一页里，而不是被隐藏的常驻页里 */
      if (d.fnOpenSettings) { try { if (window.__fnOpenSettings) window.__fnOpenSettings(); } catch (e) {} }
    });
  }

  /* 全站说明性小字单点隐藏：只留标签与数值 */
  try {
    var q = document.createElement('style'); q.id = '__fnQuietCss';
    q.textContent = '.hint,.freq-desc,.drawer-tip,.legend-tip,.side-sub,.kline-note{display:none!important}html{overflow-y:scroll}body{padding-top:8px!important}';
    document.head.appendChild(q);
  } catch (e) {}


  /* ---------- 页面清单 ---------- */
  var PAGES = [
    { p: '/',       name: '24h',   key: 'dashboard' },
    { p: '/trend',  name: '排名',   key: 'trend' },
    { p: '/freq',   name: '高频',   key: 'freq' },
    { p: '/lianban.html', name: '连板', key: 'lianban' },
    { p: '/limit',  name: '情绪',   key: 'limit' },
    { p: '/notes.html', name: '笔记', key: 'notes' },
    { p: '/history.html', name: '历史', key: 'history' }
  ];
  /* 安卓 App 跑在 file:///android_asset/www 下，包里只有 24h 一页：
     其余 5 页已从 APK 裁掉，导航裁到只剩 24h，避免点出 404。
     网页版与桌面端（http://）不受影响，仍是全量 6 页。 */
  try {
    if (location.protocol === 'file:') {
      PAGES = PAGES.filter(function (pg) { return pg.key === 'dashboard'; });
    }
  } catch (e) {}
  var DEFAULT_ORDER = PAGES.map(function (pg) { return pg.key; });
  var ORDER_KEY = 'fuyao_nav_order_v3';
  var PAGES_BY_KEY = {};
  PAGES.forEach(function (pg) { PAGES_BY_KEY[pg.key] = pg; });

  function readOrder() {
    var a = [];
    try { var raw = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]'); if (Array.isArray(raw)) a = raw; } catch (e) {}
    var out = [], seen = {};
    a.forEach(function (k) { if (PAGES_BY_KEY[k] && !seen[k]) { out.push(k); seen[k] = 1; } });
    DEFAULT_ORDER.forEach(function (k) { if (!seen[k]) { out.push(k); seen[k] = 1; } });
    return out;
  }
  function saveOrder(keys) { try { localStorage.setItem(ORDER_KEY, JSON.stringify(keys)); } catch (e) {} }

  function inIos() { return /\/ios\//.test(location.pathname); }
  function isLocal() { return inIos() || location.protocol === 'file:'; }

  /* ---------- 统一跳转 ---------- */
  window.goPage = function (p) {
    var local = isLocal();
    var ios = inIos();
    var map;
    if (local) {
      map = {
        '/':      ios ? 'index.html' : 'dashboard.html',
        '/limit': 'limit.html',
        '/history.html': 'history.html',
        '/history': 'history.html',
        '/trend': 'trend.html',
        '/freq':  'freq.html',
        '/plan.html': 'notes.html',
        '/plan':  'notes.html',
        '/notes.html': 'notes.html',
        '/notes': 'notes.html'
      };
      /* 连板页只在安卓 App（file://）里存在；iOS 单文件产物没有这一页，别给它补成 404 */
      if (!ios) {
        map['/lianban.html'] = 'lianban.html';
        map['/lianban'] = 'lianban.html';
      }
    } else {
      map = {
        '/':      '/',
        '/limit': '/limit',
        '/history.html': '/history.html',
        '/history': '/history.html',
        '/trend': '/trend',
        '/freq':  '/freq.html',
        '/plan.html': '/notes.html',
        '/plan':  '/notes.html',
        '/notes.html': '/notes.html',
        '/notes': '/notes.html',
        '/lianban.html': '/lianban.html',
        '/lianban': '/lianban.html'
      };
    }
    var target = map[p];
    if (!target) { navTo(p); return; }
    navTo(target + location.search);
  };
  function navTo(url) {
    if (FN_EMBED) { try { window.parent.postMessage({ fnNav: url }, '*'); } catch (e) {} return; }
    if (window.__fnGoing) return;
    window.__fnGoing = 1;
    /* 首选同文档切换：spa-nav.js 接管后不卸载文档，没有加载间隙；
       浏览器不支持同文档过渡时它返回 false，这里原样跳转。 */
    if (window.__fuyaoSpaGo && window.__fuyaoSpaGo(url)) {
      setTimeout(function () { window.__fnGoing = 0; }, 400);
      return;
    }
    location.href = url;
    setTimeout(function () { window.__fnGoing = 0; }, 1200);
  }
  /* ---------- 当前页判定 ---------- */
  function currentKey() {
    var pn = location.pathname;
    if (/\/history(\.html)?$/.test(pn)) return 'history';
    if (/\/lianban(\.html)?$/.test(pn)) return 'lianban';
    if (/\/limit(\.html)?$/.test(pn)) return 'limit';
    if (/\/trend(\.html)?$/.test(pn)) return 'trend';
    if (/\/freq(\.html)?$/.test(pn)) return 'freq';
    if (/\/notes(\.html)?$/.test(pn)) return 'notes';
    return 'dashboard';
  }

  /* ---------- 样式 ---------- */
  var CSS = [
    'body,body *{-webkit-text-stroke:0!important;text-shadow:none!important}',
    /* 骨架屏：加载期用静止灰块占位，不用「加载中…」文字。
       刻意不做脉冲/扫光动画——动画本身就是可感知的闪。 */
    '.sk-list{display:flex;flex-direction:column;gap:6px;padding:6px 0}',
    '.sk-row{height:34px;border-radius:10px;background:rgba(128,128,128,.13)}',
    '.sk-row:nth-child(odd){width:100%}',
    '.sk-row:nth-child(even){width:96%}',
    '.sk-chart{height:100%;min-height:220px;border-radius:12px;background:rgba(128,128,128,.10);position:relative;overflow:hidden}',
    '.sk-chart:before{content:"";position:absolute;left:8%;right:8%;top:38%;height:1px;background:rgba(128,128,128,.18)}',
    '.sk-chart:after{content:"";position:absolute;left:8%;right:8%;top:62%;height:1px;background:rgba(128,128,128,.18)}',
    'body #fnBar{width:calc(100% - 16px)!important;max-width:1320px!important;margin:8px auto 14px!important;border-radius:14px!important;border:1px solid rgba(128,128,128,.14)!important;box-shadow:0 4px 22px rgba(0,0,0,.10)!important;box-sizing:border-box!important}',
    'body.on-light #fnBar{border-color:rgba(0,0,0,.07)!important;box-shadow:0 4px 18px rgba(0,0,0,.05)!important}',
    '#fnBar{position:sticky;top:0;z-index:30;display:flex;align-items:center;flex-wrap:wrap;',
    'gap:8px;padding:8px 16px;margin:0 0 10px;background:rgba(11,18,32,.86);',
    'backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);',
    'border-bottom:1px solid rgba(255,255,255,.07)}',
    'body.bg-default #fnBar{background:rgba(11,18,32,.78)}',
    '#fnBar .fn-brand{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;',
    'color:#e6edf7;letter-spacing:.4px;white-space:nowrap;margin-right:2px}',
    '#fnBar .fn-brand i{display:inline-block;width:7px;height:7px;border-radius:50%;',
    'background:linear-gradient(135deg,#ff9a5e,#e8590c);box-shadow:0 0 8px rgba(255,154,94,.7)}',
    '#fnNav{display:flex;align-items:center;gap:2px;flex-wrap:wrap;',
    'background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.08);',
    'border-radius:10px;padding:3px}',
    '#fnNav button{background:transparent;border:none;color:#9fb0c6;padding:6px 11px;',
    'border-radius:7px;font-size:12.5px;font-weight:600;cursor:pointer;',
    'font-family:inherit;line-height:1.3;white-space:nowrap;transition:.14s}',
    '#fnNav button:hover{color:#e6edf7;background:rgba(255,255,255,.07)}',
    '#fnNav button.on{color:#04121f;background:linear-gradient(135deg,#ff9a5e,#e8590c);',
    'box-shadow:0 1px 8px rgba(255,154,94,.35)}',
    '#fnSetBtn{margin-left:auto;display:inline-flex;align-items:center;gap:5px;',
    'background:rgba(255,255,255,.06);color:#e6edf7;border:1px solid rgba(255,255,255,.1);',
    'border-radius:9px;padding:7px 13px;font-size:12.5px;font-weight:600;cursor:pointer;',
    'font-family:inherit;white-space:nowrap;transition:.14s}',
    '#fnSetBtn:hover{border-color:rgba(255,154,94,.55);color:#ff9a5e}',
    '#fnSetBtn svg{width:13px;height:13px;flex:0 0 auto}',
    /* 浅色壁纸：导航条转浅底深字 */
    'body.on-light #fnBar{background:rgba(244,247,251,.9);border-bottom-color:rgba(0,0,0,.1)}',
    'body.on-light #fnBar .fn-brand{color:#16202e}',
    'body.on-light #fnNav{background:rgba(0,0,0,.045);border-color:rgba(0,0,0,.09)}',
    'body.on-light #fnNav button{color:#4a5f78}',
    'body.on-light #fnNav button:hover{color:#16202e;background:rgba(0,0,0,.06)}',
    'body.on-light #fnNav button.on{color:#04121f;background:linear-gradient(135deg,#ff9a5e,#e8590c)}',
    'body.on-light #fnSetBtn{background:rgba(255,255,255,.92);color:#16202e;border-color:rgba(0,0,0,.14)}',
    'body.on-light #fnSetBtn:hover{color:#c2410c;border-color:rgba(2,119,189,.5)}',
    /* 窄屏：按钮更紧凑 */
    '@media(max-width:720px){',
    ' #fnBar{padding:7px 10px;gap:6px;flex-wrap:nowrap;align-items:center}',
    ' #fnBar .fn-brand{display:none}',
    ' #fnNav{padding:2px;gap:1px;flex:1 1 0%;min-width:0;overflow-x:auto;flex-wrap:nowrap;',
    '  -ms-overflow-style:none;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
    ' #fnNav::-webkit-scrollbar{display:none}',
    ' #fnNav button{padding:5px 7px;font-size:11.5px;flex:0 0 auto}',
    ' #fnSetBtn{padding:5px 8px;font-size:11.5px;margin-left:0;flex:0 0 auto}',
    '}',
    /* 各页 HTML 里还留着一份静态导航样式，窄屏下用 !important 盖掉，保证 8 个 tab 一屏排得下 */
    '@media(max-width:720px){',
    ' #fnNav button{padding:5px 7px!important;font-size:11.5px!important}',
    ' #fnSetBtn{padding:5px 7px!important;font-size:0!important;gap:0!important}',
    ' #fnSetBtn svg{width:14px!important;height:14px!important}',
    ' #fnNav{gap:0!important}',
    '}',
    /* 超窄屏（360 及以下）再收一档，8 个入口仍然一屏放得下 */
    '@media(max-width:400px){',
    ' #fnBar{padding:6px 8px!important}',
    ' #fnNav button{padding:4px 5px!important;font-size:10.5px!important;letter-spacing:-.2px}',
    ' #fnSetBtn{padding:4px 6px!important}',
    '}',
    /* 背景图/遮罩层不拦截指针，否则会盖住导航与设置按钮 */
    '.bg-img,.bg-vignette,.bg-img-tag{pointer-events:none!important}',
    /* 统一浅色卡片：纯白不透明，避免各页背景色透上来发粉/发灰 */
    'body.on-light .panel,body.on-light .pane,body.on-light .plan-head,body.on-light .card,body.on-light .kcard,body.on-light .mcell,body.on-light .index-card,body.on-light .stat-card{background:#fff!important;border-color:rgba(0,0,0,.1)!important}',
    /* 只留数据和操作：说明、免责、调试日志全部收起 */
    'body footer:not(.plan-foot),body .footer-note,body .save-hint,body .log-panel,body .unified-theme-note,body .dsh-ui-note{display:none!important}',
    'body header h1 small,body .page-head .sub{display:none!important}',
    /* 导航已经标明页面，页内大标题不再重复占一行 */
    'body header h1,body .page-head h1{display:none!important}',
    'body.ai-page header h1{display:block!important}',
    /* 全站统一内容宽度，切页不再忽宽忽窄 */
    'body .wrap,body .shell,body .container{max-width:1320px!important;margin-left:auto!important;margin-right:auto!important}',
    '@media(max-width:760px){body .wrap,body .shell,body .container{max-width:100%!important}}',
    /* 移动端关掉毛玻璃，滚动明显更轻 */
    '@media(max-width:760px){#fnBar,.panel,.card,.kcard,.mcell{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}',
    /* 排名/高频：前N名只留一个入口，筛选行更紧凑；窄屏允许换行，按钮不再被右侧裁切 */
    '@media(max-width:700px){#topSeg{display:none!important}#trendControls>.row:first-child{flex-wrap:wrap!important;gap:6px 8px!important}#customTop,#lineCap{width:auto!important;flex:0 1 auto!important;min-width:0!important;gap:4px!important;white-space:nowrap!important}#customTop input,#lineCap input{width:44px!important;min-width:0!important;font-size:13px!important;padding:5px 4px!important}#customTop button,#lineCap button{padding:5px 8px!important;font-size:11.5px!important}#srcSeg{width:auto!important;flex:1 1 100px!important;min-width:100px!important}#srcSeg button{flex:1!important;padding:6px 4px!important;font-size:11.5px!important}}',
    '@media(max-width:700px){.custom-range{width:100%!important;flex-wrap:wrap!important;overflow:visible!important;gap:4px!important}.custom-range input[type=datetime-local]{width:124px!important;flex:0 0 124px!important;font-size:10.5px!important;padding:5px 3px!important}.custom-range button{font-size:10.5px!important;padding:5px 9px!important}}',
    /* 高频榜手机端只留核心列，名字和统计不再被挤成省略号
       390 宽实测：18+76(名字)+66(前N名档数)+56(同花顺)+4×4(gap)+12(padding)=248，余下 ~102px 给名次序列 */
    '@media(max-width:700px){.freq-row{grid-template-columns:18px minmax(0,76px) minmax(0,1fr) 66px 56px!important;gap:4px!important;padding:4px 6px!important}.freq-row .freq-stat:nth-child(6),.freq-row .freq-stat:nth-child(7){display:none!important}.freq-name{font-size:12px!important}.freq-stat{font-size:10px!important}}',
    /* 排名/高频顶部：来源靠右，搜索框吃满剩余宽度，版面左右对称 */
    'body #srcSeg{margin-left:auto}',
    'body #stockSearch{flex:1 1 auto;width:auto;max-width:none}',
  ].join('');

  /* 已存在静态骨架（各页 HTML 里预置的 #fnBar）时，只补事件，不重建 DOM */
  function wireShell() {
    var bar = document.getElementById('fnBar');
    if (!bar) return false;
    var nav = document.getElementById('fnNav');
    if (nav && !nav.__wired) {
      nav.__wired = 1;
      nav.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || !b.dataset.page) return;
        window.goPage(b.dataset.page);
      });
    }
    var sb = document.getElementById('fnSetBtn');
    if (sb && !sb.__wired) {
      sb.__wired = 1;
      sb.addEventListener('click', openSettings);
    }
    // 补齐 PAGES 中缺失的按钮（新增页面无需改各页静态骨架）
    if (nav) {
      /* 先清掉已经下线的页面按钮（静态骨架里的历史/预案/旧涨停），
         再接 PAGES 补齐并同步文案，避免出现两个「连板」。 */
      Array.prototype.forEach.call(nav.querySelectorAll('button[data-page]'), function (b) {
        var p0 = b.getAttribute('data-page');
        var keep = PAGES.some(function (x) { return x.p === p0; });
        if (!keep && b.parentNode) b.parentNode.removeChild(b);
      });
      PAGES.forEach(function (pg) {
        var hit = null;
        Array.prototype.forEach.call(nav.querySelectorAll('button[data-page]'), function (b) {
          if (b.getAttribute('data-page') === pg.p) hit = b;
        });
        if (!hit) {
          var nb = document.createElement('button');
          nb.type = 'button'; nb.textContent = pg.name;
          nb.setAttribute('data-page', pg.p);
          nav.appendChild(nb);
        } else if (hit.textContent !== pg.name) {
          hit.textContent = pg.name;
        }
      });
    }
    // 高亮纠正（静态骨架按文件名写死，这里按实际 pathname 再校一次）
    var cur = currentKey();
    if (nav) {
      Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b) {
        var k = keyNameOf(b.dataset.page);
        b.classList.toggle('on', k === cur);
      });
    }
    return true;
  }

  function keyNameOf(p) {
    if (p === '/') return 'dashboard';
    var hit = PAGES.filter(function (x) { return x.p === p; })[0];
    return hit ? hit.key : '';
  }

  /* ---------- 导航顺序自定义 ---------- */
  function applyOrderToDom() {
    var bar = document.getElementById('fnBar');
    var nav = document.getElementById('fnNav');
    if (!bar || !nav) return;
    var btns = {};
    Array.prototype.forEach.call(nav.querySelectorAll('button[data-page]'), function (b) {
      btns[keyNameOf(b.getAttribute('data-page'))] = b;
    });
    readOrder().forEach(function (k) { if (btns[k]) nav.appendChild(btns[k]); });
  }
  function persistOrder() {
    var nav = document.getElementById('fnNav');
    if (!nav) return;
    var keys = [];
    Array.prototype.forEach.call(nav.querySelectorAll('button[data-page]'), function (b) {
      keys.push(keyNameOf(b.getAttribute('data-page')));
    });
    saveOrder(keys);
  }
  /* ---------- 导航顺序：长按（触屏）/ 按住（鼠标）直接拖动，松手即存 ---------- */
  var DRAG_HOLD = 380;     /* 触屏长按判定，ms */
  var DRAG_TOL  = 8;       /* 判定前允许的手抖，px */
  var dragSt = null;       /* 当前拖动状态 */
  var clickBlockUntil = 0; /* 拖动结束后短暂屏蔽误触点击 */

  var DRAG_CSS = [
    '#fnNav button{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;',
    ' -webkit-tap-highlight-color:transparent}',
    '#fnNav .fn-ph{flex:0 0 auto;box-sizing:border-box;border-radius:7px;',
    ' border:1px dashed rgba(255,154,94,.7);background:rgba(255,154,94,.14)}',
    'body.on-light #fnNav .fn-ph{background:rgba(255,154,94,.2);border-color:rgba(194,65,12,.75)}',
    '.fn-dragging{position:fixed!important;z-index:100090;margin:0!important;padding:0!important;',
    ' display:flex!important;align-items:center;justify-content:center;box-sizing:border-box;',
    ' pointer-events:none;border:0!important;border-radius:8px!important;white-space:nowrap;',
    ' font-family:inherit!important;font-weight:600!important;',
    ' background:linear-gradient(135deg,#ff9a5e,#e8590c)!important;color:#04121f!important;',
    ' box-shadow:0 12px 30px rgba(0,0,0,.45);transform:scale(1.07);cursor:grabbing}',
    '#fnNav.fn-drag-on{cursor:grabbing}',
    '#fnNav.fn-drag-on button{cursor:grabbing}',
    'body.fn-drag-active{-webkit-user-select:none;user-select:none;cursor:grabbing}'
  ].join('');

  function ensureDragStyle() {
    if (document.getElementById('fnDragStyle')) return;
    var st = document.createElement('style');
    st.id = 'fnDragStyle'; st.textContent = DRAG_CSS;
    document.head.appendChild(st);
  }
  /* 旧的「⇄」排序入口已废弃：残留就删掉 */
  function removeSortBtn() {
    var b = document.getElementById('fnSortBtn');
    if (b && b.parentNode) b.parentNode.removeChild(b);
    document.body.classList.remove('fn-sort-mode');
  }

  function visibleNavBtns(nav, skip) {
    var out = [];
    Array.prototype.forEach.call(nav.querySelectorAll('button[data-page]'), function (b) {
      if (b !== skip && b.offsetParent !== null) out.push(b);
    });
    return out;
  }

  function startDrag() {
    var d = dragSt;
    if (!d || d.active) return;
    clearTimeout(d.timer);
    var btn = d.btn, nav = d.nav, r = btn.getBoundingClientRect();
    d.active = 1; d.w = r.width; d.h = r.height;
    /* 抓手指的位置（相对按钮），夹在按钮内，避免跳动 */
    d.gx = Math.min(Math.max(d.x0 - r.left, 4), Math.max(r.width - 4, 4));
    d.gy = Math.min(Math.max(d.y0 - r.top, 4), Math.max(r.height - 4, 4));
    d.origNext = btn.nextSibling;
    d.origDisplay = btn.style.display;

    var ph = document.createElement('div');
    ph.className = 'fn-ph';
    ph.style.width = r.width + 'px';
    ph.style.height = r.height + 'px';
    nav.insertBefore(ph, btn);
    d.ph = ph;
    btn.style.display = 'none';

    var g = btn.cloneNode(true);
    g.removeAttribute('id');
    g.className = 'fn-dragging';
    g.style.display = 'flex';
    g.style.width = r.width + 'px';
    g.style.height = r.height + 'px';
    g.style.fontSize = (getComputedStyle(btn).fontSize || '12.5px');
    g.style.left = (d.x - d.gx) + 'px';
    g.style.top  = (d.y - d.gy) + 'px';
    document.body.appendChild(g);
    d.ghost = g;

    nav.classList.add('fn-drag-on');
    document.body.classList.add('fn-drag-active');
    try { nav.setPointerCapture(d.id); } catch (_) {}
    clickBlockUntil = Date.now() + 600000;
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
    d.raf = requestAnimationFrame(dragLoop);
  }

  /* 根据指针位置把占位块插到该去的位置 */
  function placePh() {
    var d = dragSt; if (!d || !d.active) return;
    var nav = d.nav, ph = d.ph;
    var el = document.elementFromPoint(d.x, d.y);
    var hit = (el && el.closest) ? el.closest('button[data-page]') : null;
    if (hit && hit !== d.btn) {
      var r = hit.getBoundingClientRect();
      var ref = (d.x > r.left + r.width / 2) ? hit.nextSibling : hit;
      if (ph.parentNode !== nav || ph.nextSibling !== ref) nav.insertBefore(ph, ref);
      return;
    }
    if (!el || !el.closest || !el.closest('#fnBar')) return;   /* 移出导航条：保持原位 */
    var list = visibleNavBtns(nav, d.btn);
    if (!list.length) return;
    var f = list[0].getBoundingClientRect();
    var l = list[list.length - 1].getBoundingClientRect();
    if (d.x < f.left) { if (ph.nextSibling !== list[0]) nav.insertBefore(ph, list[0]); }
    else if (d.x > l.right && nav.lastChild !== ph) nav.appendChild(ph);
  }

  function moveDrag() {
    var d = dragSt; if (!d || !d.active) return;
    d.ghost.style.left = (d.x - d.gx) + 'px';
    d.ghost.style.top  = (d.y - d.gy) + 'px';
  }

  /* 手指贴近边缘时自动横滚（窄屏导航是横向滚动条） */
  function dragLoop() {
    var d = dragSt;
    if (!d || !d.active) return;
    var nr = d.nav.getBoundingClientRect(), step = 0;
    if (d.x < nr.left + 32) step = -(Math.min(18, Math.ceil((nr.left + 32 - d.x) / 2) + 6));
    else if (d.x > nr.right - 32) step = Math.min(18, Math.ceil((d.x - (nr.right - 32)) / 2) + 6);
    if (step) d.nav.scrollLeft += step;
    placePh();
    d.raf = requestAnimationFrame(dragLoop);
  }

  function finishDrag(commit) {
    var d = dragSt; if (!d) return;
    clearTimeout(d.timer);
    if (d.raf) cancelAnimationFrame(d.raf);
    if (!d.active) { dragSt = null; return; }
    var btn = d.btn, nav = d.nav, ph = d.ph, g = d.ghost;
    if (g && g.parentNode) g.parentNode.removeChild(g);
    btn.style.display = d.origDisplay || '';
    if (commit && ph && ph.parentNode) {
      ph.parentNode.insertBefore(btn, ph);
      ph.parentNode.removeChild(ph);
      persistOrder();
    } else {
      if (ph && ph.parentNode) ph.parentNode.removeChild(ph);
      if (d.origNext && d.origNext.parentNode === nav) nav.insertBefore(btn, d.origNext);
      else nav.appendChild(btn);
    }
    nav.classList.remove('fn-drag-on');
    document.body.classList.remove('fn-drag-active');
    try { nav.releasePointerCapture(d.id); } catch (_) {}
    dragSt = null;
    clickBlockUntil = Date.now() + 350;
  }

  function ensureDrag() {
    ensureDragStyle();
    var nav = document.getElementById('fnNav');
    if (!nav || nav.__dragWired) return;
    nav.__dragWired = 1;

    /* 拖完那一下的 click 在捕获阶段拦掉，页面原有的跳转监听不受影响 */
    nav.addEventListener('click', function (e) {
      if (Date.now() < clickBlockUntil) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    nav.addEventListener('contextmenu', function (e) {
      if (dragSt && dragSt.active) e.preventDefault();
    });

    nav.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var btn = e.target.closest ? e.target.closest('button[data-page]') : null;
      if (!btn) return;
      if (dragSt) finishDrag(true);
      dragSt = {
        btn: btn, nav: nav, id: e.pointerId,
        mouse: (e.pointerType || 'mouse') === 'mouse',
        x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: 0
      };
      /* 注意：这里不能 setPointerCapture，否则 pointerup 会被重定向到 nav，
         点击的 target 变成 nav，按钮原生点击跳转就失效了。改为真正拖动时再捕获。 */
      if (!dragSt.mouse) dragSt.timer = setTimeout(startDrag, DRAG_HOLD);
    });

    nav.addEventListener('pointermove', function (e) {
      var d = dragSt; if (!d || e.pointerId !== d.id) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.active) {
        var dx = Math.abs(d.x - d.x0), dy = Math.abs(d.y - d.y0);
        if (d.mouse) { if (dx > 4 || dy > 4) startDrag(); }
        /* 触屏：还没到长按时间就滑走了 → 当成滚动/滑动，放弃排序 */
        else if (dx > DRAG_TOL || dy > DRAG_TOL) { clearTimeout(d.timer); dragSt = null; }
        return;
      }
      if (e.cancelable) e.preventDefault();
      moveDrag();
    }, { passive: false });

    nav.addEventListener('pointerup', function (e) {
      var d = dragSt; if (!d || e.pointerId !== d.id) return;
      if (d.active) finishDrag(true);
      else { clearTimeout(d.timer); dragSt = null; }
    });
    nav.addEventListener('pointercancel', function (e) {
      var d = dragSt; if (!d || e.pointerId !== d.id) return;
      finishDrag(false);
    });
    window.addEventListener('pointerup', function (e) {
      var d = dragSt; if (!d || e.pointerId !== d.id) return;
      if (d.active) finishDrag(true);
      else { clearTimeout(d.timer); dragSt = null; }
    }, true);
    /* 拖动过程中禁掉页面滚动（含 iOS 长按放大镜） */
    document.addEventListener('touchmove', function (e) {
      if (dragSt && dragSt.active && e.cancelable) e.preventDefault();
    }, { passive: false });
    window.addEventListener('blur', function () { if (dragSt) finishDrag(false); });
  }

  /* ---------- 插入 DOM ---------- */
  function ensureStyle() {
    if (document.getElementById('fnStyle')) return;
    var st = document.createElement('style');
    st.id = 'fnStyle';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function build() {
    ensureStyle();
    if (wireShell()) { removeSortBtn(); applyOrderToDom(); ensureDrag(); return; }

    var bar = document.createElement('div');
    bar.id = 'fnBar';

    var brand = document.createElement('div');
    brand.className = 'fn-brand';
    brand.innerHTML = '<i></i>聚焦';
    bar.appendChild(brand);

    var nav = document.createElement('nav');
    nav.id = 'fnNav';
    var cur = currentKey();
    readOrder().forEach(function (k) {
      var pg = PAGES_BY_KEY[k];
      if (!pg) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = pg.name;
      b.setAttribute('data-page', pg.p);
      if (pg.key === cur) b.className = 'on';
      b.addEventListener('click', function () { window.goPage(pg.p); });
      nav.appendChild(b);
    });
    bar.appendChild(nav);

    var setBtn = document.createElement('button');
    setBtn.id = 'fnSetBtn';
    setBtn.type = 'button';
    setBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/>' +
      '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>设置';
    setBtn.addEventListener('click', openSettings);
    bar.appendChild(setBtn);

    document.body.insertBefore(bar, document.body.firstChild);
    applyOrderToDom();
    ensureDrag();
  }

  /* ---------- 统一设置面板：补「功能说明」树状区 + 免责 ---------- */
  var HELP = [
    { t: '24h 记录', p: '/',
      d: '每小时抓同花顺热榜 TOP100 并落盘，关机缺口开机可补；点股票看 K 线，按天导出 Excel。' },
    { t: '连板情绪', p: '/limit',
      d: '每交易日 15:05 收盘存一份涨停梯队 / 炸板率 / 晋级率快照；按天到时刻树状回看，点股票或指数看 K 线。' },
    { t: '排名走势', p: '/trend',
      d: '纵轴名次 / 横轴整点看热度变化；前 N 名、快捷或自定义区间，搜索聚焦单只，点折线可只留那一条。' },
    { t: '高频上榜', p: '/freq',
      d: '统计所选时间段内频繁进入前 N 名的股票：上榜次数、最好/最新名次、排名变化序列；点行看排名走势，点名字看 K 线。' },
    { t: '历史热榜', p: '/history.html',
      d: '查看扶摇 API 返回的近 1 年每日热榜 TOP30；按日期前后翻看，点股票看 K 线。' }
  ];

  function ensureHelpInPanel() {
    return; /* 8790 要求删除功能说明 */
    var panel = document.getElementById('stPanel');
    if (!panel || document.getElementById('fnHelpTree')) return;

    var box = document.createElement('div');
    box.id = 'fnHelpTree';
    box.className = 'fn-help';
    var html = ['<div class="fn-help-title">功能说明</div>'];
    HELP.forEach(function (h) {
      html.push(
        '<details class="fn-ht"><summary>' + h.t + '</summary>' +
        '<div class="fn-ht-body">' + h.d +
        '<span class="fn-ht-go" data-go="' + h.p + '">前往</span></div></details>'
      );
    });
    html.push('<details class="fn-ht"><summary>免责声明</summary>' +
      '<div class="fn-ht-body">所有数据仅供学习研究，不构成投资建议；据此操作风险自负。</div></details>');
    box.innerHTML = html.join('');

    box.addEventListener('click', function (e) {
      var go = e.target.closest ? e.target.closest('.fn-ht-go') : null;
      if (!go) return;
      var mask = document.getElementById('stMask');
      if (mask) { mask.classList.remove('open'); mask.style.display = 'none'; }
      document.body.style.overflow = '';
      window.goPage(go.getAttribute('data-go'));
    });

    panel.appendChild(box);

    /* ---------- 更多设置：把各页原有的专用设置面板（云端同步 / Key / 自检 / 更新）接进来 ---------- */
    if (document.getElementById('setModal')) {
      var more = document.createElement('div');
      more.className = 'fn-more';
      more.innerHTML = '<div class="fn-more-title">数据与同步</div>' +
        '<button type="button" class="fn-more-btn" id="fnMoreBtn">云端同步 · Key · 自检 · 版本更新</button>' +
        '<div class="fn-more-hint">补齐缺失整点记录、配置 API Key、检查后台自检与版本更新。</div>';
      panel.appendChild(more);
      more.querySelector('#fnMoreBtn').addEventListener('click', function () {
        var mask = document.getElementById('stMask');
        if (mask) { mask.classList.remove('open'); mask.style.display = 'none'; }
        document.body.style.overflow = '';
        var sb = document.getElementById('setBtn');
        if (sb) sb.click();
      });
    } else if (document.getElementById('settingsDrawer')) {
      /* 复盘工具页：原「个性化设置」抽屉（运行日志 / 查询日志 / 运行环境 / 版本更新 / 恢复默认） */
      var moreT = document.createElement('div');
      moreT.className = 'fn-more';
      moreT.innerHTML = '<div class="fn-more-title">工具与数据</div>' +
        '<button type="button" class="fn-more-btn" id="fnMoreBtnT">运行日志 · 查询日志 · 运行环境 · 版本更新</button>' +
        '<div class="fn-more-hint">查看抓取日志、历史查询日志与运行环境，检查版本更新或恢复默认设置。</div>';
      panel.appendChild(moreT);
      moreT.querySelector('#fnMoreBtnT').addEventListener('click', function () {
        var mask = document.getElementById('stMask');
        if (mask) { mask.classList.remove('open'); mask.style.display = 'none'; }
        document.body.style.overflow = '';
        if (typeof window.fuyaoOpenToolDrawer === 'function') window.fuyaoOpenToolDrawer();
        else {
          var d = document.getElementById('settingsDrawer');
          if (d) d.classList.add('open');
          var bd = document.getElementById('settingsBackdrop');
          if (bd) bd.classList.add('open');
        }
      });
    }

    /* 面板内样式 */
    var st = document.createElement('style');
    st.textContent = [
      '#fnHelpTree{margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.1)}',
      '#fnHelpTree .fn-help-title{font-size:11.5px;color:#8fa3c0;margin-bottom:8px;letter-spacing:.4px}',
      '#fnHelpTree .fn-ht{border:1px solid rgba(255,255,255,.09);border-radius:8px;',
      ' background:rgba(255,255,255,.025);margin-bottom:5px;overflow:hidden}',
      '#fnHelpTree .fn-ht summary{cursor:pointer;padding:8px 10px;font-size:12px;font-weight:600;',
      ' list-style:none;user-select:none;color:#e6edf7;display:flex;justify-content:space-between;align-items:center}',
      '#fnHelpTree .fn-ht summary::-webkit-details-marker{display:none}',
      '#fnHelpTree .fn-ht summary::after{content:"⌄";font-size:11px;opacity:.5;transition:transform .2s}',
      '#fnHelpTree .fn-ht[open] summary::after{transform:rotate(180deg)}',
      '#fnHelpTree .fn-ht-body{padding:0 10px 10px;font-size:11.5px;line-height:1.75;color:#8fa3c0}',
      '#fnHelpTree .fn-ht-go{display:inline-block;margin-top:6px;font-size:11px;color:#ff9a5e;',
      ' cursor:pointer;border-bottom:1px dashed rgba(255,154,94,.5)}',
      'body.on-light #fnHelpTree{border-top-color:rgba(0,0,0,.1)}',
      'body.on-light #fnHelpTree .fn-help-title{color:#4a5f78}',
      'body.on-light #fnHelpTree .fn-ht{background:rgba(255,255,255,.6);border-color:rgba(0,0,0,.1)}',
      'body.on-light #fnHelpTree .fn-ht summary{color:#16202e}',
      'body.on-light #fnHelpTree .fn-ht-body{color:#41556b}',
      'body.on-light #fnHelpTree .fn-ht-go{color:#c2410c}',
      '#fnHelpTree .fn-more{margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.09)}',
      '#fnHelpTree .fn-more-title{font-size:11.5px;color:#8fa3c0;margin-bottom:7px;letter-spacing:.4px}',
      '#fnHelpTree .fn-more-btn{width:100%;text-align:left;background:rgba(255,154,94,.12);',
      ' color:#bfe7ff;border:1px solid rgba(255,154,94,.35);border-radius:9px;padding:9px 12px;',
      ' font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}',
      '#fnHelpTree .fn-more-btn:hover{background:rgba(255,154,94,.2)}',
      '#fnHelpTree .fn-more-hint{font-size:11px;color:#8fa3c0;margin-top:6px;line-height:1.7}',
      'body.on-light #fnHelpTree .fn-more{border-top-color:rgba(0,0,0,.1)}',
      'body.on-light #fnHelpTree .fn-more-title{color:#4a5f78}',
      'body.on-light #fnHelpTree .fn-more-btn{background:rgba(2,119,189,.1);color:#01579b;border-color:rgba(2,119,189,.3)}',
      'body.on-light #fnHelpTree .fn-more-hint{color:#41556b}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------- 旧悬浮「外观」入口彻底下线 ----------
     背景：shared-theme-ui.js 曾在 body 里注入 56×30 的「外观」浮钮，
     z-index 100003 比设置遮罩 100002 还高；一旦注入时间晚于下面的
     600/1600/3000ms 清理点（例如点设置才懒加载该脚本），就会永久留在页面上，
     在设置面板右侧压住「数据同步」一行。这里加样式兜底 + 观察器，注入即移除。 */
  function killNavSetting() {
    var x = document.getElementById('stNavSetting');
    if (x && x.parentNode) x.parentNode.removeChild(x);
  }
  function guardNavSetting() {
    if (window.__fnNavSettingGuard) return;
    window.__fnNavSettingGuard = 1;
    try {
      if (!document.getElementById('fnKillNavSettingCss')) {
        var st = document.createElement('style');
        st.id = 'fnKillNavSettingCss';
        st.textContent = '#stNavSetting{display:none!important}';
        document.head.appendChild(st);
      }
    } catch (_) {}
    killNavSetting();
    try {
      new MutationObserver(function () { killNavSetting(); }).observe(document.body, { childList: true });
    } catch (_) {}
  }

  /* ---------- 统一设置入口 ---------- */
  function openSettings() {
    /* 旧悬浮「外观」钮若已注入（z-index 高于遮罩），打开设置前先清掉 */
    killNavSetting();
    /* 8790：齿轮直接弹出页面自带「设置」面板(#setModal)，复用其填地址/记录逻辑 */
    var _sb = document.getElementById('setBtn');
    if (_sb && document.getElementById('setModal')) { _sb.click(); return; }
    /* 其它页：统一走全站五分类设置面板（shared-settings.js，与 24h 页同款） */
    if (window.FuyaoOpenSettings) {
      try { window.FuyaoOpenSettings('conn'); return; } catch (_) {}
    }
    /* 其它页：统一设置面板（shared-settings.js 注入）。
       字体列表改为打开时才懒加载，避免首屏检测几百个字体造成卡顿。 */
    var p = document.getElementById('stPanel');
    if (p) {
      ensureHelpInPanel();
      /* 字体懒加载失败不能拖垮整个设置面板，否则就是「点设置没反应」 */
      try { if (window.fuyaoLoadFonts) window.fuyaoLoadFonts(); } catch (_) {}
      var mask = document.getElementById('stMask');
      if (mask) { mask.style.display = 'flex'; mask.classList.add('open'); }
      try { purgeTextFx(); } catch (_) {}
      /* 版本号占位符「当前 v…」要填成真实版本，否则看起来像坏了 */
      try {
        var vm = document.getElementById('stVerMsg');
        if (vm && /^当前\s*v?\s*[…]?$/.test((vm.textContent || '').trim())) {
          var vv = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
          if (vv) vm.textContent = '当前 v' + vv + ' · 已是最新';
        }
      } catch (_) {}
      document.body.style.overflow = 'hidden';
      return;
    }
    /* 兜底：本页还没加载 shared-theme-ui 时，动态加载后重试；试过一次还不行就用内置面板 */
    if (window.__fnSetTried) { buildFallbackSettings(); return; }
    window.__fnSetTried = 1;
    var s = document.createElement('script');
    s.src = (function () {
      var local = isLocal();
      return local ? 'shared-settings.js' : '/shared-settings.js';
    })();
    s.onload = function () { setTimeout(openSettings, 60); };
    s.onerror = function () {
      /* 最后兜底：交给页面自己的设置按钮 */
      var b = document.getElementById('setBtn');
      if (b) { b.click(); return; }
      buildFallbackSettings();
    };
    document.body.appendChild(s);
  }

  /* 任何页面兜底设置面板：保证「设置」点下去一定有反应 */
  function buildFallbackSettings() {
    if (document.getElementById('fnFallbackMask')) {
      document.getElementById('fnFallbackMask').style.display = 'flex';
      return;
    }
    var mask = document.createElement('div');
    mask.id = 'fnFallbackMask';
    mask.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;' +
      'justify-content:center;background:rgba(6,11,20,.62);padding:18px';
    var ver = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
    var card = document.createElement('div');
    card.style.cssText = 'width:min(92vw,380px);max-height:80vh;overflow:auto;background:#eef3f9;' +
      'color:#16202e;border-radius:16px;padding:0 0 14px;box-shadow:0 18px 50px rgba(0,0,0,.35)';
    card.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px">' +
        '<b style="font-size:15px">设置</b>' +
        '<button type="button" id="fnFbClose" style="height:28px;padding:0 14px;border-radius:999px;' +
        'border:1px solid rgba(0,0,0,.12);background:#fff;color:#16202e;font:inherit;font-size:12px;cursor:pointer">返回</button>' +
      '</div>' +
      '<div style="padding:0 16px">' +
        '<div style="background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:12px;padding:12px 14px;margin-bottom:10px">' +
          '<div style="font-size:12px;color:#5b7089;margin-bottom:6px">版本</div>' +
          '<div style="font-size:13px;font-weight:600">当前 v' + (ver || '未知') + '</div>' +
          '<button type="button" id="fnFbUpdate" style="margin-top:10px;width:100%;height:34px;border-radius:9px;' +
          'border:1px solid rgba(255,154,94,.45);background:rgba(255,154,94,.14);color:#c2410c;font:inherit;' +
          'font-size:12.5px;font-weight:600;cursor:pointer">检查更新</button>' +
          '<div id="fnFbMsg" style="font-size:11.5px;color:#5b7089;margin-top:7px"></div>' +
        '</div>' +
        '<div style="background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:12px;padding:12px 14px">' +
          '<div style="font-size:12px;color:#5b7089;margin-bottom:8px">下载页</div>' +
          '<button type="button" id="fnFbDl" style="width:100%;height:34px;border-radius:9px;' +
          'border:1px solid rgba(2,119,189,.3);background:rgba(2,119,189,.1);color:#01579b;font:inherit;' +
          'font-size:12.5px;font-weight:600;cursor:pointer">打开 GitHub 下载页</button>' +
        '</div>' +
      '</div>';
    mask.appendChild(card);
    document.body.appendChild(mask);
    card.querySelector('#fnFbClose').onclick = function () { mask.style.display = 'none'; };
    mask.onclick = function (e) { if (e.target === mask) mask.style.display = 'none'; };
    card.querySelector('#fnFbDl').onclick = function () {
      window.open('https://huuohuo.github.io/fuyao-hot/download/', '_blank');
    };
    card.querySelector('#fnFbUpdate').onclick = function () {
      var msg = card.querySelector('#fnFbMsg');
      msg.textContent = '检查中…';
      if (window.FuyaoUpdate && window.FuyaoUpdate.check) {
        window.FuyaoUpdate.check({ manual: true }).then(function (r) {
          msg.textContent = (r && r.message) || '已是最新';
        }).catch(function () { msg.textContent = '检查失败，请稍后重试'; });
      } else {
        fetch('=' + Date.now())
          .then(function (r) { return r.text(); })
          .then(function (t) {
            var m = /version:\s*'([^']+)'/.exec(t);
            var remote = m ? m[1] : '';
            var cur = ver;
            if (remote && cur && remote !== cur) msg.textContent = '发现新版本 v' + remote + '，去下载页更新';
            else msg.textContent = '已是最新 v' + (cur || '');
          })
          .catch(function () { msg.textContent = '检查失败，请稍后重试'; });
      }
    };
  }
  window.fuyaoOpenSettings = openSettings;

  /* ---------- 清掉各页遗留的重复导航按钮 ---------- */
  function cleanup() {
    /* 运行时双保险：即使某页 HTML 还留着旧导航按钮，也让它不可见，
       避免与统一导航重复（静态文件已批量清理，这里只兜残留）。 */
    var sel = 'header button[onclick*="goPage"],header button[onclick*="toolGoPage"],' +
      '.header button[onclick*="goPage"],.header button[onclick*="toolGoPage"],' +
      '.head-tools button[onclick*="goPage"],nav.nav-row,nav#navRow';
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      if (list[i].closest('#fnBar')) continue;
      list[i].style.display = 'none';
    }
    /* 旧的外观悬浮按钮（tool 页会强制显示 stBtn）停用，统一走导航条「设置」 */
    var st = document.getElementById('stBtn');
    if (st) st.style.setProperty('display', 'none', 'important');
    /* 右下角「外观」浮钮：各页都有各自的一份注入，直接移除，避免和顶部设置重复 */
    var ns = document.getElementById('stNavSetting');
    if (ns && ns.parentNode) ns.parentNode.removeChild(ns);
    /* 内联副本晚注入 / 懒加载注入的情况：样式兜底 + MutationObserver 常驻清理 */
    guardNavSetting();
    /* 连板页原「外观」按钮也并入设置，避免重复入口 */
    var tb = document.getElementById('themeBtn');
    if (tb) tb.style.setProperty('display', 'none', 'important');
    /* 面板已建好时预注入功能说明，打开即见 */
    ensureHelpInPanel();
    /* 各页的「外观」浮钮可能在 cleanup 之后才注入，补两刀 */
    [600, 1600, 3000].forEach(function (ms) {
      setTimeout(function () {
        var x = document.getElementById('stNavSetting');
        if (x && x.parentNode) x.parentNode.removeChild(x);
      }, ms);
    });
  }

  /* 文字阴影/文字描边是已下线的旧功能，任何页面、任何设置面板都不再显示 */
  function purgeTextFx() {
    if (document.body) document.body.classList.remove('st-shadow', 'st-stroke');
    try {
      document.documentElement.style.setProperty('--text-shadow-override', 'none');
      document.documentElement.style.setProperty('--text-stroke-width', '0');
    } catch (e) {}
    var list = document.querySelectorAll('details');
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var sm = d.firstElementChild;
      var txt = sm && sm.tagName === 'SUMMARY' ? (sm.textContent || '').trim() : '';
      if (txt === '文字阴影' || txt === '文字描边') d.remove();
    }
  }
  purgeTextFx();

  /* shared-theme-ui 是独立脚本，可能晚于本脚本执行 → 延迟多轮补清 */
  var _tries = 0;
  function cleanupLater() {
    cleanup();
    purgeTextFx();
    if (_tries++ < 25) setTimeout(cleanupLater, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { build(); cleanupLater(); });
  } else {
    build(); cleanupLater();
  }

  /* 时间段成对输入识别：xxxFrom / xxxTo（同类型 date 或 datetime-local） */
  function rangePairOf(inp) {
    if (!inp || inp.tagName !== 'INPUT' || !inp.id) return null;
    var t = inp.type;
    if (t !== 'date' && t !== 'datetime-local') return null;
    var m = /^(.+)From$/.exec(inp.id), from = inp, to = null;
    if (m) {
      to = document.getElementById(m[1] + 'To');
    } else {
      m = /^(.+)To$/.exec(inp.id);
      if (!m) return null;
      to = inp;
      from = document.getElementById(m[1] + 'From');
    }
    if (!from || !to || to === from || to.type !== t) return null;
    return { from: from, to: to, kind: t === 'datetime-local' ? 'datetime' : 'date' };
  }

  /* ============================================================
   * 全站统一日期 / 时间选择器（历史页同款日历弹窗）
   * 接管所有 input[type=date] 与 input[type=datetime-local]：
   * - date：点击弹日历，选中后回填 YYYY-MM-DD 并关闭（历史页原体验不变）
   * - datetime-local：同一日历弹窗 + 时 / 分选择，点「确定」回填
   *   YYYY-MM-DDTHH:mm，不改动原有 .value 读取逻辑
   * 保留 min/max 限制；同一时刻只有一个弹窗，点另一个输入自动切换。
   * ============================================================ */
  (function initDatePicker() {
    if (window.__FUYAO_DATEPICKER__) return;
    window.__FUYAO_DATEPICKER__ = 1;
    var CSS = [
      '.fuyao-dp{position:fixed;z-index:100050;width:280px;background:var(--dp-bg,#1b2433);',
      '  border:1px solid rgba(255,154,94,.35);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.45);',
      '  padding:12px;color:var(--dp-fg,#e6edf5);font-size:13px;user-select:none;display:none}',
      'body.on-light .fuyao-dp{--dp-bg:#fff;--dp-fg:#1a2330;--dp-hover:rgba(255,154,94,.14)}',
      '.fuyao-dp .dp-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}',
      '.fuyao-dp .dp-head button{background:transparent;border:0;color:var(--dp-fg,#e6edf5);cursor:pointer;',
      '  font-size:18px;width:28px;height:28px;border-radius:6px;line-height:1}',
      '.fuyao-dp .dp-head button:hover{background:rgba(255,154,94,.18)}',
      '.fuyao-dp .dp-title{font-weight:600;font-size:14px;color:#ff9a5e}',
      'body.on-light .fuyao-dp .dp-title{color:#c96a1f}',
      '.fuyao-dp .dp-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}',
      '.fuyao-dp .dp-wd{text-align:center;font-size:11px;color:#8fa3bb;padding:4px 0}',
      '.fuyao-dp .dp-day{text-align:center;padding:6px 0;border-radius:6px;cursor:pointer;line-height:1}',
      '.fuyao-dp .dp-day:hover{background:rgba(255,154,94,.2)}',
      '.fuyao-dp .dp-day.today{outline:1px solid #ff9a5e}',
      '.fuyao-dp .dp-day.sel{background:#ff9a5e;color:#1a1206;font-weight:700}',
      '.fuyao-dp .dp-day.out{color:#5a6b80;cursor:default}',
      '.fuyao-dp .dp-day.dis{color:#4a586b;cursor:not-allowed;opacity:.5}',
      '.fuyao-dp .dp-time{display:flex;align-items:center;gap:6px;margin-top:8px;padding-top:8px;',
      '  border-top:1px dashed rgba(255,154,94,.25)}',
      '.fuyao-dp .dp-time[hidden]{display:none}',
      '.fuyao-dp .dp-time .dp-time-lbl{font-size:12px;color:#8fa3bb}',
      '.fuyao-dp .dp-time select{background:rgba(255,154,94,.14);border:1px solid rgba(255,154,94,.35);',
      '  color:var(--dp-fg,#e6edf5);border-radius:6px;padding:4px 6px;font-size:12px;outline:none;',
      '  cursor:pointer;font-variant-numeric:tabular-nums}',
      '.fuyao-dp .dp-time .dp-colon{opacity:.6}',
      'body.on-light .fuyao-dp .dp-time{border-top-color:rgba(0,0,0,.08)}',
      'body.on-light .fuyao-dp .dp-time .dp-time-lbl{color:#5a708a}',
      'body.on-light .fuyao-dp .dp-wd{color:#5a708a}',
      'body.on-light .fuyao-dp .dp-time select{background:#fff;color:#1a2330;border-color:rgba(0,0,0,.18)}',
      'body.on-light .fuyao-dp .dp-day.out{color:#9aa9ba}',
      'body.on-light .fuyao-dp .dp-day.dis{color:#b3bfcc}',
      '.fuyao-dp .dp-foot{display:flex;gap:6px;margin-top:8px}',
      '.fuyao-dp .dp-foot button{flex:1;background:rgba(255,154,94,.12);border:1px solid rgba(255,154,94,.35);',
      '  color:var(--dp-fg,#e6edf5);border-radius:6px;padding:5px 0;cursor:pointer;font-size:12px}',
      '.fuyao-dp .dp-foot button:hover{background:rgba(255,154,94,.28)}',
      '.fuyao-dp .dp-foot button.dp-ok{background:rgba(255,154,94,.28);font-weight:600}',
      'input[type=date].dp-active,input[type=datetime-local].dp-active{cursor:pointer}',
      '/* 隐藏原生日历图标，避免与自定义日历图标重叠 */',
      'input[type=date].dp-native::-webkit-calendar-picker-indicator,',
      'input[type=datetime-local].dp-native::-webkit-calendar-picker-indicator{opacity:0;width:0}'
    ].join('');
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var popup = document.createElement('div');
    popup.className = 'fuyao-dp';
    popup.innerHTML =
      '<div class="dp-head"><button type="button" class="dp-prev">‹</button>' +
      '<span class="dp-title"></span><button type="button" class="dp-next">›</button></div>' +
      '<div class="dp-grid"></div>' +
      '<div class="dp-time" hidden><span class="dp-time-lbl">时间</span>' +
      '<select class="dp-hh" aria-label="小时"></select><span class="dp-colon">:</span>' +
      '<select class="dp-mm" aria-label="分钟"></select></div>' +
      '<div class="dp-foot"><button type="button" class="dp-today">今天</button>' +
      '<button type="button" class="dp-clear">清空</button>' +
      '<button type="button" class="dp-close">关闭</button>' +
      '<button type="button" class="dp-ok" style="display:none">确定</button></div>';
    document.body.appendChild(popup);

    var grid = popup.querySelector('.dp-grid');
    var title = popup.querySelector('.dp-title');
    var timeRow = popup.querySelector('.dp-time');
    var hhSel = popup.querySelector('.dp-hh');
    var mmSel = popup.querySelector('.dp-mm');
    var okBtn = popup.querySelector('.dp-ok');
    var closeBtn = popup.querySelector('.dp-close');
    var curInput = null;
    var curMode = 'date';
    var viewY = 0, viewM = 0, draft = null;

    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function ymd(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }
    (function fillTimeOptions() {
      for (var h = 0; h < 24; h++) {
        var oh = document.createElement('option');
        oh.value = pad(h); oh.textContent = pad(h);
        hhSel.appendChild(oh);
      }
      for (var mi = 0; mi < 60; mi++) {
        var om = document.createElement('option');
        om.value = pad(mi); om.textContent = pad(mi);
        mmSel.appendChild(om);
      }
    })();
    function parse(v) {
      var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v || '');
      if (!m) return null;
      return { y: +m[1], m: +m[2] - 1, d: +m[3],
        hh: m[4] != null ? +m[4] : null, mm: m[5] != null ? +m[5] : null };
    }
    function defaultTime(inp) {
      var m = /[T ](\d{2}):(\d{2})/.exec((inp && inp.value) || '');
      if (m) return { hh: +m[1], mm: +m[2] };
      return inp && (inp.id === 'rangeTo' || inp.id === 'searchEnd')
        ? { hh: 23, mm: 59 } : { hh: 0, mm: 0 };
    }
    function inRange(y, m, d) {
      var v = ymd(y, m, d);
      var mn = curInput && curInput.min ? String(curInput.min).slice(0, 10) : '';
      var mx = curInput && curInput.max ? String(curInput.max).slice(0, 10) : '';
      if (mn && v < mn) return false;
      if (mx && v > mx) return false;
      return true;
    }
    function render() {
      title.textContent = viewY + ' 年 ' + (viewM + 1) + ' 月';
      var html = ['日','一','二','三','四','五','六'].map(function (w) { return '<div class="dp-wd">' + w + '</div>'; }).join('');
      var first = new Date(viewY, viewM, 1).getDay();
      var days = new Date(viewY, viewM + 1, 0).getDate();
      var prevDays = new Date(viewY, viewM, 0).getDate();
      var today = new Date();
      var sel = (curMode === 'datetime' && draft) ? draft : (curInput ? parse(curInput.value) : null);
      for (var i = 0; i < first; i++) html += '<div class="dp-day out">' + (prevDays - first + 1 + i) + '</div>';
      for (var d = 1; d <= days; d++) {
        var cls = 'dp-day';
        if (today.getFullYear() === viewY && today.getMonth() === viewM && today.getDate() === d) cls += ' today';
        if (sel && sel.y === viewY && sel.m === viewM && sel.d === d) cls += ' sel';
        if (!inRange(viewY, viewM, d)) cls += ' dis';
        html += '<div class="' + cls + '" data-d="' + d + '">' + d + '</div>';
      }
      var total = first + days, tail = (7 - total % 7) % 7;
      for (var j = 1; j <= tail; j++) html += '<div class="dp-day out">' + j + '</div>';
      grid.innerHTML = html;
    }
    function place(inp) {
      if (!inp) return;
      var r = inp.getBoundingClientRect();
      popup.style.visibility = 'hidden';
      popup.style.display = 'block';
      var w = popup.offsetWidth || 280, h = popup.offsetHeight || 300;
      var maxLeft = window.innerWidth - w - 8;
      var left = Math.max(8, Math.min(r.left, maxLeft));
      var top = r.bottom + 4;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
      top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
      popup.style.left = left + 'px';
      // .fuyao-dp 是 position:fixed，top 直接用视口坐标，不能加 scrollY
      popup.style.top = top + 'px';
      popup.style.visibility = '';
    }
    function fire(inp) {
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function open(inp) {
      if (curInput && curInput !== inp) close();
      curInput = inp;
      curMode = inp.type === 'datetime-local' ? 'datetime' : 'date';
      var n = new Date();
      var todayP = { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
      var p = parse(inp.value);
      if (curMode === 'datetime') {
        draft = p ? { y: p.y, m: p.m, d: p.d } : todayP;
        var t = defaultTime(inp);
        hhSel.value = pad(t.hh);
        mmSel.value = pad(t.mm);
        timeRow.hidden = false;
        okBtn.style.display = '';
        closeBtn.textContent = '取消';
        viewY = draft.y; viewM = draft.m;
      } else {
        draft = null;
        if (!p) p = parse(inp.min) || parse(inp.max) || todayP;
        timeRow.hidden = true;
        okBtn.style.display = 'none';
        closeBtn.textContent = '关闭';
        viewY = p.y; viewM = p.m;
      }
      render();
      place(inp);
    }
    function close() {
      popup.style.display = 'none';
      curInput = null;
      draft = null;
      popup.style.visibility = '';
    }
    function choose(y, m, d) {
      if (!curInput || !inRange(y, m, d)) return;
      if (curMode === 'datetime') {
        draft = { y: y, m: m, d: d };
        render();
        return;
      }
      curInput.value = ymd(y, m, d);
      fire(curInput);
      close();
    }
    function confirm() {
      if (!curInput || curMode !== 'datetime') return;
      var d = draft || { y: viewY, m: viewM, d: 1 };
      if (!inRange(d.y, d.m, d.d)) return;
      var hh = Number(hhSel.value), mm = Number(mmSel.value);
      if (!(hh >= 0 && hh <= 23)) hh = 0;
      if (!(mm >= 0 && mm <= 59)) mm = 0;
      curInput.value = ymd(d.y, d.m, d.d) + 'T' + pad(hh) + ':' + pad(mm);
      fire(curInput);
      close();
    }

    document.addEventListener('click', function (e) {
      var t = e.target;
      // 点日历内部
      if (t && t.nodeType !== 1) t = t.parentNode;
      if (popup.contains(t)) {
        var day = t.closest ? t.closest('.dp-day:not(.out):not(.dis)') : null;
        if (day) { choose(viewY, viewM, +day.getAttribute('data-d')); return; }
        if (t.closest('.dp-prev')) { viewM--; if (viewM < 0) { viewM = 11; viewY--; } render(); return; }
        if (t.closest('.dp-next')) { viewM++; if (viewM > 11) { viewM = 0; viewY++; } render(); return; }
        if (t.closest('.dp-today')) {
          var n = new Date();
          var ny = n.getFullYear(), nm = n.getMonth(), nd = n.getDate();
          if (!inRange(ny, nm, nd)) return;
          if (curMode === 'datetime') {
            draft = { y: ny, m: nm, d: nd };
            viewY = ny; viewM = nm;
            render();
          } else {
            choose(ny, nm, nd);
          }
          return;
        }
        if (t.closest('.dp-clear')) {
          if (curInput) { curInput.value = ''; fire(curInput); }
          close(); return;
        }
        if (t.closest('.dp-close')) { close(); return; }
        if (t.closest('.dp-ok')) { confirm(); return; }
        return;
      }
      // 点 input[type=date] / input[type=datetime-local]
      var inp = t && t.closest ? t.closest('input[type=date],input[type=datetime-local]') : null;
      if (inp) {
        // 时间段成对输入交给 initRangePicker 的双月区间面板
        if (rangePairOf(inp)) { close(); return; }
        if (!inp.classList.contains('dp-bound')) inp.classList.add('dp-bound');
        e.preventDefault();
        // 同一个输入框再次点击保持当前弹窗状态；切到另一个输入框时旧弹窗关闭并在新位置打开
        if (curInput === inp && popup.style.display === 'block') { place(inp); return; }
        if (curInput) close();
        open(inp);
        return;
      }
      close();
    }, true);

    // 保留键盘输入能力；Esc 关闭，日期时间模式在弹窗内回车确认
    document.addEventListener('keydown', function (e) {
      if (!curInput) return;
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'Enter' && curMode === 'datetime' && e.target && popup.contains(e.target) &&
          e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        confirm();
      }
    });
    // 页面滚动 / 窗口缩放时跟随输入框重新定位（fixed 坐标直接取 getBoundingClientRect）
    window.addEventListener('scroll', function () {
      if (curInput && popup.style.display === 'block') place(curInput);
    }, true);
    window.addEventListener('resize', function () {
      if (curInput && popup.style.display === 'block') place(curInput);
    });
  })();

  /* ============================================================
   * 全站统一「时间段」选择器（双月日历区间面板）
   * 接管成对出现的 xxxFrom / xxxTo（#rangeFrom/#rangeTo、#statFrom/#statTo …）：
   * - 点任一方弹出双月日历：先点开始日期，再点结束日期，第二下立即回填并生效
   * - datetime-local 对附带起止时 / 分选择（默认 00:00 / 23:59），改时分即时生效
   * - 先点结束日期再点更早的日期自动对调；同一天时保证结束时间晚于开始时间
   * - 生效沿用各页原有链路：触发结束框 change + 点击同前缀的 xxxApply 按钮
   * 单日期输入（history 等）仍走 initDatePicker，不受影响。
   * ============================================================ */
  (function initRangePicker() {
    if (window.__FUYAO_RANGEPICKER__) return;
    window.__FUYAO_RANGEPICKER__ = 1;
    var CSS = [
      '.fuyao-drp{position:fixed;z-index:100050;width:520px;max-width:calc(100vw - 16px);box-sizing:border-box;',
      '  background:var(--dp-bg,#1b2433);border:1px solid rgba(255,154,94,.35);border-radius:12px;',
      '  box-shadow:0 12px 40px rgba(0,0,0,.45);padding:10px 14px 12px;color:var(--dp-fg,#e6edf5);',
      '  font-size:13px;user-select:none;display:none}',
      'body.on-light .fuyao-drp{--dp-bg:#fff;--dp-fg:#1a2330}',
      '.fuyao-drp.narrow{width:300px}',
      '.fuyao-drp .drp-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}',
      '.fuyao-drp .drp-steps{display:flex;align-items:center;gap:6px;font-size:12px}',
      '.fuyao-drp .drp-step{display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 4px;border-radius:999px;',
      '  border:1px solid rgba(255,154,94,.25);color:#8fa3bb}',
      '.fuyao-drp .drp-step i{font-style:normal;width:16px;height:16px;border-radius:50%;display:inline-flex;',
      '  align-items:center;justify-content:center;font-size:11px;background:rgba(255,154,94,.16);color:#ff9a5e}',
      '.fuyao-drp .drp-step.on{background:rgba(255,154,94,.16);border-color:rgba(255,154,94,.6);color:#ff9a5e;font-weight:600}',
      '.fuyao-drp .drp-step.on i{background:#ff9a5e;color:#1a1206}',
      '.fuyao-drp .drp-arrow{color:#5a6b80;font-size:11px}',
      '.fuyao-drp .drp-close{background:transparent;border:0;color:#8fa3bb;font-size:12px;cursor:pointer;padding:2px 6px;border-radius:6px}',
      '.fuyao-drp .drp-close:hover{color:var(--dp-fg,#e6edf5);background:rgba(255,154,94,.14)}',
      '.fuyao-drp .drp-head{display:flex;align-items:center;gap:6px;margin-bottom:2px}',
      '.fuyao-drp .drp-head button{background:transparent;border:0;color:var(--dp-fg,#e6edf5);cursor:pointer;',
      '  font-size:18px;width:28px;height:28px;border-radius:6px;line-height:1;flex:0 0 auto}',
      '.fuyao-drp .drp-head button:hover{background:rgba(255,154,94,.18)}',
      '.fuyao-drp .drp-titles{flex:1;display:flex;gap:14px;font-weight:600;font-size:14px;color:#ff9a5e}',
      '.fuyao-drp .drp-titles span{flex:1;text-align:center}',
      '.fuyao-drp .drp-grids{display:flex;gap:14px}',
      '.fuyao-drp .drp-grid{flex:1;display:grid;grid-template-columns:repeat(7,1fr);gap:2px;min-width:0}',
      '.fuyao-drp.narrow .drp-grid2,.fuyao-drp.narrow .drp-t2{display:none}',
      '.fuyao-drp .drp-wd{text-align:center;font-size:11px;color:#8fa3bb;padding:4px 0}',
      '.fuyao-drp .drp-day{text-align:center;padding:6px 0;border-radius:6px;cursor:pointer;line-height:1}',
      '.fuyao-drp .drp-day:hover{background:rgba(255,154,94,.2)}',
      '.fuyao-drp .drp-day.today{outline:1px solid #ff9a5e}',
      '.fuyao-drp .drp-day.out{color:#5a6b80;cursor:default}',
      '.fuyao-drp .drp-day.out:hover{background:transparent}',
      '.fuyao-drp .drp-day.dis{color:#4a586b;cursor:not-allowed;opacity:.5}',
      '.fuyao-drp .drp-day.dis:hover{background:transparent}',
      '.fuyao-drp .drp-day.r-in{background:rgba(255,154,94,.16);border-radius:0}',
      '.fuyao-drp .drp-day.r-start,.fuyao-drp .drp-day.r-end{background:#ff9a5e;color:#1a1206;font-weight:700}',
      '.fuyao-drp .drp-day.r-start{border-radius:6px 0 0 6px}',
      '.fuyao-drp .drp-day.r-end{border-radius:0 6px 6px 0}',
      '.fuyao-drp .drp-day.r-start.r-end{border-radius:6px}',
      '.fuyao-drp .drp-day.r-start:hover,.fuyao-drp .drp-day.r-end:hover{background:#ff9a5e}',
      '.fuyao-drp .drp-time{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px;padding-top:8px;',
      '  border-top:1px dashed rgba(255,154,94,.25);font-size:12px}',
      '.fuyao-drp .drp-time[hidden]{display:none}',
      '.fuyao-drp .drp-time .drp-tl{font-size:12px;color:#8fa3bb}',
      '.fuyao-drp .drp-time .drp-tgap{flex:1}',
      '.fuyao-drp .drp-time select{background:rgba(255,154,94,.14);border:1px solid rgba(255,154,94,.35);',
      '  color:var(--dp-fg,#e6edf5);border-radius:6px;padding:4px 6px;font-size:12px;outline:none;cursor:pointer;',
      '  font-variant-numeric:tabular-nums}',
      '.fuyao-drp .drp-time .drp-colon{opacity:.6}',
      '.fuyao-drp .drp-foot{margin-top:8px;font-size:12px;color:#8fa3bb;font-variant-numeric:tabular-nums}',
      'body.on-light .fuyao-drp .drp-titles{color:#c96a1f}',
      'body.on-light .fuyao-drp .drp-wd,body.on-light .fuyao-drp .drp-cur,body.on-light .fuyao-drp .drp-tl,',
      'body.on-light .fuyao-drp .drp-close{color:#5a708a}',
      'body.on-light .fuyao-drp .drp-day.out{color:#9aa9ba}',
      'body.on-light .fuyao-drp .drp-day.dis{color:#b3bfcc}',
      'body.on-light .fuyao-drp .drp-day.r-in{color:#1a2330}',
      'body.on-light .fuyao-drp .drp-time{border-top-color:rgba(0,0,0,.08)}',
      'body.on-light .fuyao-drp .drp-time select{background:#fff;color:#1a2330;border-color:rgba(0,0,0,.18)}'
    ].join('');
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var popup = document.createElement('div');
    popup.className = 'fuyao-drp';
    popup.innerHTML =
      '<div class="drp-top"><div class="drp-steps">' +
        '<span class="drp-step drp-s1"><i>1</i>开始</span><span class="drp-arrow">→</span>' +
        '<span class="drp-step drp-s2"><i>2</i>结束</span></div>' +
        '<button type="button" class="drp-close">关闭</button></div>' +
      '<div class="drp-head"><button type="button" class="drp-prev" aria-label="上一月">‹</button>' +
        '<div class="drp-titles"><span class="drp-t1"></span><span class="drp-t2"></span></div>' +
        '<button type="button" class="drp-next" aria-label="下一月">›</button></div>' +
      '<div class="drp-grids"><div class="drp-grid drp-grid1"></div><div class="drp-grid drp-grid2"></div></div>' +
      '<div class="drp-time" hidden>' +
        '<span class="drp-tl">开始</span>' +
        '<select class="drp-h1" aria-label="开始小时"></select><span class="drp-colon">:</span>' +
        '<select class="drp-mi1" aria-label="开始分钟"></select>' +
        '<span class="drp-tgap"></span>' +
        '<span class="drp-tl">结束</span>' +
        '<select class="drp-h2" aria-label="结束小时"></select><span class="drp-colon">:</span>' +
        '<select class="drp-mi2" aria-label="结束分钟"></select>' +
      '</div>' +
      '<div class="drp-foot"><span class="drp-cur"></span></div>';
    document.body.appendChild(popup);

    var grid1 = popup.querySelector('.drp-grid1');
    var grid2 = popup.querySelector('.drp-grid2');
    var title1 = popup.querySelector('.drp-t1');
    var title2 = popup.querySelector('.drp-t2');
    var timeRow = popup.querySelector('.drp-time');
    var h1 = popup.querySelector('.drp-h1'), mi1 = popup.querySelector('.drp-mi1');
    var h2 = popup.querySelector('.drp-h2'), mi2 = popup.querySelector('.drp-mi2');
    var curEl = popup.querySelector('.drp-cur');
    var step1 = popup.querySelector('.drp-s1'), step2 = popup.querySelector('.drp-s2');
    var WD = ['日', '一', '二', '三', '四', '五', '六'];

    var active = false, applying = false, anchor = null, pair = null, kind = 'date';
    var pS = null, pE = null, step = 'start', hover = null;
    var vY = 0, vM = 0;
    var t1 = { hh: 0, mm: 0 }, t2 = { hh: 23, mm: 59 };

    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function ymd(d) { return d.y + '-' + pad(d.m + 1) + '-' + pad(d.d); }
    function parse(v) {
      var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v || '');
      if (!m) return null;
      return { y: +m[1], m: +m[2] - 1, d: +m[3], hh: m[4] != null ? +m[4] : null, mm: m[5] != null ? +m[5] : null };
    }
    function now() { var n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; }
    function fillOpts(sel, n) {
      for (var i = 0; i < n; i++) {
        var o = document.createElement('option');
        o.value = pad(i); o.textContent = pad(i);
        sel.appendChild(o);
      }
    }
    fillOpts(h1, 24); fillOpts(mi1, 60); fillOpts(h2, 24); fillOpts(mi2, 60);
    function syncTimes() {
      h1.value = pad(t1.hh); mi1.value = pad(t1.mm);
      h2.value = pad(t2.hh); mi2.value = pad(t2.mm);
    }
    function bounds() {
      var mn = '', mx = '';
      var list = pair ? [pair.from, pair.to] : [];
      for (var i = 0; i < list.length; i++) {
        var a = parse(list[i].min), b = parse(list[i].max);
        if (a) { var s = ymd(a); if (!mn || s > mn) mn = s; }
        if (b) { var e = ymd(b); if (!mx || e < mx) mx = e; }
      }
      return { mn: mn, mx: mx };
    }
    function curText() {
      if (!pS && !pE) return '未选择';
      var s = pS ? ymd(pS) : '…';
      if (!pE) return s + ' → …';
      var e = ymd(pE);
      if (e < s) { var tmp = s; s = e; e = tmp; }
      if (kind === 'datetime') {
        return s + ' ' + pad(t1.hh) + ':' + pad(t1.mm) + ' → ' + e + ' ' + pad(t2.hh) + ':' + pad(t2.mm);
      }
      return s + ' → ' + e;
    }
    function paint() {
      var bd = bounds();
      var ts = ymd(now());
      var a = '', b = '';
      if (pS && pE) {
        a = ymd(pS); b = ymd(pE);
        if (b < a) { var tmp = a; a = b; b = tmp; }
      } else if (pS) {
        a = ymd(pS); b = a;
        if (step === 'end' && hover) {
          if (hover < a) { b = a; a = hover; } else { b = hover; }
        }
      }
      var cells = popup.querySelectorAll('.drp-day[data-v]');
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i], v = c.getAttribute('data-v');
        var cls = 'drp-day';
        if (v === ts) cls += ' today';
        if ((bd.mn && v < bd.mn) || (bd.mx && v > bd.mx)) cls += ' dis';
        if (a && b && v >= a && v <= b) {
          if (v === a) cls += ' r-start';
          if (v === b) cls += ' r-end';
          if (v !== a && v !== b) cls += ' r-in';
        }
        c.className = cls;
      }
      step1.classList.toggle('on', step === 'start');
      step2.classList.toggle('on', step === 'end');
      curEl.textContent = curText();
    }
    function buildGrid(el, y, m) {
      var html = '';
      for (var w = 0; w < 7; w++) html += '<div class="drp-wd">' + WD[w] + '</div>';
      var first = new Date(y, m, 1).getDay();
      var days = new Date(y, m + 1, 0).getDate();
      var prevDays = new Date(y, m, 0).getDate();
      for (var i = 0; i < first; i++) html += '<div class="drp-day out">' + (prevDays - first + 1 + i) + '</div>';
      for (var d = 1; d <= days; d++) {
        html += '<div class="drp-day" data-v="' + ymd({ y: y, m: m, d: d }) + '">' + d + '</div>';
      }
      var total = first + days, tail = (7 - total % 7) % 7;
      for (var j = 1; j <= tail; j++) html += '<div class="drp-day out">' + j + '</div>';
      el.innerHTML = html;
    }
    function render() {
      popup.classList.toggle('narrow', window.innerWidth < 560);
      var y2 = vY, m2 = vM + 1;
      if (m2 > 11) { m2 = 0; y2++; }
      title1.textContent = vY + ' 年 ' + (vM + 1) + ' 月';
      title2.textContent = y2 + ' 年 ' + (m2 + 1) + ' 月';
      buildGrid(grid1, vY, vM);
      buildGrid(grid2, y2, m2);
      paint();
    }
    function place(inp) {
      if (!inp) return;
      var r = inp.getBoundingClientRect();
      popup.style.visibility = 'hidden';
      popup.style.display = 'block';
      var w = popup.offsetWidth || 520, h = popup.offsetHeight || 330;
      var maxLeft = window.innerWidth - w - 8;
      var left = Math.max(8, Math.min(r.left, maxLeft));
      var top = r.bottom + 4;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
      top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
      popup.style.left = left + 'px';
      popup.style.top = top + 'px';
      popup.style.visibility = '';
    }
    function open(p, inp) {
      pair = p; anchor = inp; active = true; kind = p.kind;
      var a = parse(p.from.value), b = parse(p.to.value);
      pS = a ? { y: a.y, m: a.m, d: a.d } : null;
      pE = b ? { y: b.y, m: b.m, d: b.d } : null;
      t1 = (kind === 'datetime' && a && a.hh != null) ? { hh: a.hh, mm: a.mm } : { hh: 0, mm: 0 };
      t2 = (kind === 'datetime' && b && b.hh != null) ? { hh: b.hh, mm: b.mm } : { hh: 23, mm: 59 };
      step = (pS && !pE) ? 'end' : 'start';
      hover = null;
      var base = pS || pE || now();
      vY = base.y; vM = base.m;
      timeRow.hidden = kind !== 'datetime';
      syncTimes();
      render();
      place(inp);
    }
    function close() {
      popup.style.display = 'none';
      popup.style.visibility = '';
      active = false; anchor = null; pair = null;
      pS = null; pE = null; step = 'start'; hover = null;
    }
    function shiftMonth(delta) {
      vM += delta;
      if (vM < 0) { vM = 11; vY--; }
      else if (vM > 11) { vM = 0; vY++; }
      render();
    }
    function normalize() {
      if (!pS || !pE) return;
      if (ymd(pE) < ymd(pS)) { var tmp = pS; pS = pE; pE = tmp; }
      if (kind === 'datetime' && ymd(pS) === ymd(pE)) {
        var sm = t1.hh * 60 + t1.mm, em = t2.hh * 60 + t2.mm;
        if (em <= sm) {
          if (sm < 23 * 60 + 59) t2 = { hh: 23, mm: 59 };
          else t1 = { hh: 0, mm: 0 };
          syncTimes();
        }
      }
    }
    function fmtFull(d, t) {
      var s = ymd(d);
      return kind === 'datetime' ? s + 'T' + pad(t.hh) + ':' + pad(t.mm) : s;
    }
    function writeInputs() {
      var fv = fmtFull(pS, t1), tv = fmtFull(pE, t2);
      if (pair.from.value !== fv) pair.from.value = fv;
      if (pair.to.value !== tv) pair.to.value = tv;
    }
    function applyPair() {
      var from = pair.from, to = pair.to;
      to.dispatchEvent(new Event('change', { bubbles: true }));
      var m = /^(.+)From$/.exec(from.id);
      if (m) {
        var btn = document.getElementById(m[1] + 'Apply');
        if (btn) {
          /* 程序触发的 click 也会冒泡到下面的 document 处理器，不能被当成「点外面」关掉弹窗 */
          applying = true;
          try { btn.click(); } finally { applying = false; }
        }
      }
    }
    function commit() {
      normalize();
      writeInputs();
      applyPair();
      close();
    }
    function pick(v) {
      if (!pair) return;
      var bd = bounds();
      if ((bd.mn && v < bd.mn) || (bd.mx && v > bd.mx)) return;
      var d = parse(v);
      if (!d) return;
      if (step === 'start' || !pS) {
        pS = { y: d.y, m: d.m, d: d.d };
        pE = null; step = 'end'; hover = null;
        paint();
        return;
      }
      pE = { y: d.y, m: d.m, d: d.d };
      commit();
    }

    document.addEventListener('click', function (e) {
      if (applying) return;
      var t = e.target;
      if (t && t.nodeType !== 1) t = t.parentNode;
      if (active && popup.contains(t)) {
        if (t.closest('.drp-prev')) { shiftMonth(-1); return; }
        if (t.closest('.drp-next')) { shiftMonth(1); return; }
        if (t.closest('.drp-close')) { close(); return; }
        var cell = t.closest('.drp-day[data-v]');
        if (cell && !cell.classList.contains('dis')) pick(cell.getAttribute('data-v'));
        return;
      }
      var inp = t && t.closest ? t.closest('input[type=date],input[type=datetime-local]') : null;
      var p = inp ? rangePairOf(inp) : null;
      if (p) {
        e.preventDefault();
        if (active && pair && (inp === pair.from || inp === pair.to)) { anchor = inp; place(inp); return; }
        if (active) close();
        open(p, inp);
        return;
      }
      if (active) close();
    }, true);

    popup.addEventListener('mouseover', function (e) {
      if (!active || step !== 'end' || !pS) return;
      var t = e.target;
      if (t && t.nodeType !== 1) t = t.parentNode;
      var c = t && t.closest ? t.closest('.drp-day[data-v]') : null;
      var v = (c && !c.classList.contains('dis')) ? c.getAttribute('data-v') : null;
      if (v === hover) return;
      hover = v;
      paint();
    });
    popup.addEventListener('mouseleave', function () {
      if (hover) { hover = null; paint(); }
    });
    popup.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'SELECT') return;
      if (t === h1) t1.hh = +t.value;
      else if (t === mi1) t1.mm = +t.value;
      else if (t === h2) t2.hh = +t.value;
      else if (t === mi2) t2.mm = +t.value;
      else return;
      if (pS && pE) {
        normalize();
        writeInputs();
        applyPair();
      }
      paint();
    });
    document.addEventListener('keydown', function (e) {
      if (active && e.key === 'Escape') close();
    });
    window.addEventListener('scroll', function () {
      if (active && anchor) place(anchor);
    }, true);
    window.addEventListener('resize', function () {
      if (!active || !anchor) return;
      render();
      place(anchor);
    });
  })();

  /* ============================================================
   * 空白日期框回填「最近一天」
   * 原生 input[type=date] 空值会显示「年/月/日」占位，和整体界面不搭。
   * 统一回填最新一档快照的日期（取不到则回退今天）。
   * limit 页的 statFrom / statTo 空白代表「全部」，由该页按数据区间自行回填。
   * ============================================================ */
  (function fillBlankDates() {
    if (window.__FUYAO_DATEFILL__) return;
    window.__FUYAO_DATEFILL__ = 1;
    var cache = null, fallback = null, failures = 0;
    function todayStr() {
      var d = new Date();
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
    function fill(dateStr) {
      if (!dateStr) return;
      var list = document.querySelectorAll('input[type=date]');
      for (var i = 0; i < list.length; i++) {
        var inp = list[i];
        if (inp.value) continue;
        if (inp.id === 'statFrom' || inp.id === 'statTo') continue;
        if (inp.min && dateStr < inp.min) continue;
        if (inp.max && dateStr > inp.max) continue;
        inp.value = dateStr;
      }
    }
    function load() {
      if (cache) { fill(cache); return; }
      if (failures >= 3) { fill(fallback || todayStr()); return; }
      var done = false;
      var settle = function (v) {
        if (done) return;
        done = true;
        if (v) { cache = v; fill(v); }
        else { failures++; fallback = fallback || todayStr(); fill(fallback); }
      };
      try {
        if (!window.fetch) { settle(null); return; }
        fetch('/api/records?limit=1', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var it = j && j.items && j.items[0];
            var v = it ? String(it.id || it.capturedAt || '').slice(0, 10) : '';
            settle(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
          })
          .catch(function () { settle(null); });
        setTimeout(function () { settle(null); }, 3000);
      } catch (e) { settle(null); }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', load);
    } else { load(); }
    setTimeout(load, 900);
    setTimeout(load, 2000);
    /* 页面里的「重置 / 清空」会把日期置空，事后补一次，别让占位又冒出来 */
    function refillSoon() {
      setTimeout(function () { fill(cache || fallback); }, 0);
    }
    document.addEventListener('click', refillSoon, false);
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.tagName === 'INPUT' && t.type === 'date' && !t.value) refillSoon();
    }, true);
  })();

  /* 嵌入模式下由父文档转发「设置」点击：面板必须开在当前可见的那一页里 */
  window.__fnOpenSettings = openSettings;
})();

/* 预取其余八个页面：点导航时 HTML 已在缓存里，少一次往返等待 */
(function () {
  try {
    if (window.__fnEmbed) return;      /* 常驻页已经整页加载过，不需要再预取 */
    var hrefs = ['/', '/trend', '/freq', '/lianban.html', '/limit', '/notes.html', '/history.html'];
    var here = location.pathname;
    for (var i = 0; i < hrefs.length; i++) {
      if (hrefs[i] === here) continue;
      var l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = hrefs[i];
      document.head.appendChild(l);
    }
  } catch (e) {}
})();

