/* ============================================================
 * shared-settings.js — 全站统一「设置」面板（与 24h 页完全同款 · 单源）
 *
 * 24h 页（dashboard.html）保留其页面内 #setModal；其它所有页面由本文件注入
 * 完全相同的五分类居中双栏浮窗：
 *   连接与同步 / 外观 / 运行与导入 / 数据与备份 / 关于与更新
 * 旧版 shared-theme-ui 的四分类外观面板已删除，不再存在第二套设置。
 *
 * 用法：在 shared-theme-ui.js 之前引入（其他页）；dashboard 不加载本文件。
 * ============================================================ */
(function () {
  'use strict';
  if (window.__FUYAO_SETTINGS__) return;
  window.__FUYAO_SETTINGS__ = 1;
  // 24h 页自带同款 #setModal 与完整逻辑，不重复注入
  if (document.getElementById('setModal')) return;

  var KEY = 'fuyao_dash_theme';
  var VERSION_URL = window.__FUYAO_VERSION_URL__ || 'https://fuyao-hot-update.github.io/version.js';
  var DOWNLOAD_URL = 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/';
  var IS_LOCAL_DESKTOP = false;
  try {
    IS_LOCAL_DESKTOP = /^https?:$/.test(location.protocol) && !/\.github\.io$/i.test(location.hostname);
  } catch (e) {}
  var panelInited = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function base() {
    try { return String(localStorage.getItem('fuyao_pc_base') || '').replace(/\/+$/, ''); } catch (e) { return ''; }
  }
  function j(path, opts) {
    return fetch(base() + path, opts).then(function (r) { return r.json(); });
  }
  function postJson(path, body) {
    return j(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  }
  function setM(el, t, k) { if (el) { el.textContent = t || ''; el.className = 'msg' + (k ? ' ' + k : ''); } }
  function fmtBytes(n) {
    if (n == null || !isFinite(n)) return '—';
    var b = Number(n);
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return (b / 1024).toFixed(0) + ' KB';
    return b + ' B';
  }
  function fmtNum(n) { return Number(n || 0).toLocaleString('zh-CN'); }
  function cmpVer(a, b) {
    var x = String(a || '').split('.'), y = String(b || '').split('.'), n = Math.max(x.length, y.length);
    for (var i = 0; i < n; i++) {
      var p = parseInt(x[i], 10) || 0, q = parseInt(y[i], 10) || 0;
      if (p > q) return 1; if (p < q) return -1;
    }
    return 0;
  }

  /* ---------------- 完整样式（与 24h 页 .fn-settings 视觉同源） ---------------- */
  (function injectCss() {
    if ($('stFullSettingsCss')) return;
    var st = document.createElement('style');
    st.id = 'stFullSettingsCss';
    st.textContent = [
      '#stMask{position:fixed;inset:0;z-index:100002;background:rgba(15,23,42,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);display:none;align-items:center;justify-content:center;padding:24px;overflow:hidden}',
      '#stMask.open{display:flex}',
      '@keyframes fnSetIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}',
      '.fn-settings{width:min(1060px,94vw);height:min(720px,88vh);max-height:92dvh;max-width:1040px;background:#fff;color:#1f2329;border-radius:18px;box-shadow:0 28px 90px rgba(15,23,42,.35),0 0 0 1px rgba(15,23,42,.06);display:flex;overflow:hidden;text-align:left;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-size:14px;line-height:1.45;letter-spacing:0;animation:fnSetIn .18s ease;box-sizing:border-box;--text:#1f2329;--dim:#7b8494;--line:#e7eaf0;--panel:#fff;--panelSolid:#fff;--accent:#2f7bf6;margin:0;padding:0}',
      '.fn-settings *{box-sizing:border-box}',
      '.fn-set-side{width:224px;flex:0 0 224px;background:#f2f3f5;border-right:1px solid rgba(15,23,42,.06);display:flex;flex-direction:column;padding:16px 12px 12px;gap:10px;overflow:hidden;min-height:0}',
      '.fn-set-search{position:relative;flex:0 0 auto}',
      '.fn-set-search input{width:100%!important;height:38px;border-radius:10px;border:1px solid rgba(15,23,42,.08)!important;background:#fff!important;padding:0 12px 0 34px!important;font-size:13px!important;color:#1f2329!important;outline:none;-webkit-appearance:none;appearance:none;margin:0}',
      '.fn-set-search svg{position:absolute;left:11px;top:50%;width:15px;height:15px;margin-top:-7.5px;opacity:.4;pointer-events:none}',
      '.fn-set-nav{flex:1;min-height:0;overflow-y:auto;margin:2px -4px 0;padding:0 4px 4px;display:flex;flex-direction:column;gap:3px}',
      '.fn-set-nav-item{display:flex;align-items:center;gap:10px;width:100%;border:none!important;background:transparent!important;color:#2b3038!important;padding:8px 10px!important;border-radius:10px!important;font-size:13.5px!important;font-weight:500;cursor:pointer;text-align:left;transition:background .12s;line-height:1.3;box-shadow:none!important;background-image:none!important;font-family:inherit}',
      '.fn-set-nav-item:hover{background:rgba(15,23,42,.055)!important}',
      '.fn-set-nav-item.active{background:#fff!important;color:#111827!important;font-weight:600;box-shadow:0 1px 4px rgba(15,23,42,.1)!important}',
      '.fn-set-nav-item[hidden]{display:none!important}',
      '.fn-set-ico{width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;color:#fff;flex:0 0 28px;background:linear-gradient(135deg,#4c8df6,#2f6ef0);font-weight:700;line-height:1}',
      '.fn-set-ico.orange{background:linear-gradient(135deg,#ffb14a,#ff8a2a)}',
      '.fn-set-ico.purple{background:linear-gradient(135deg,#a78bfa,#7c5cf0)}',
      '.fn-set-ico.green{background:linear-gradient(135deg,#34c759,#1faa47)}',
      '.fn-set-ico.teal{background:linear-gradient(135deg,#2dd4bf,#0d9488)}',
      '.fn-set-ico.gray{background:linear-gradient(135deg,#9ca3af,#6b7280)}',
      '.fn-set-user{margin-top:auto;flex:0 0 auto;background:#fff;border:1px solid rgba(15,23,42,.06);border-radius:12px;padding:9px 10px;display:flex;align-items:center;gap:10px;box-shadow:0 1px 4px rgba(15,23,42,.04)}',
      '.fn-set-user b{display:block;font-size:12.5px;color:#1f2329;line-height:1.3}',
      '.fn-set-user span{display:block;font-size:10.5px;color:#8a9099;margin-top:1px;line-height:1.3}',
      '.fn-set-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:#fbfbfc;overflow:hidden}',
      '.fn-set-head{position:relative;height:56px;flex:0 0 56px;display:flex;align-items:center;justify-content:center;padding:0 56px}',
      '.fn-set-title{font-size:15px;font-weight:700;color:#1f2329;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.fn-set-close{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:none!important;background:transparent!important;color:#4b5563!important;font-size:22px!important;line-height:1;border-radius:8px!important;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0!important;box-shadow:none!important;font-family:inherit}',
      '.fn-set-close:hover{background:rgba(15,23,42,.07)!important;color:#111827!important}',
      '.fn-set-body{flex:1;min-height:0;overflow-y:auto;padding:4px 26px 28px;scrollbar-width:thin;display:block}',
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
      '.fn-set-row-ico.gray{background:linear-gradient(135deg,#9ca3af,#6b7280)}',
      '.fn-set-row-main{flex:1;min-width:0}',
      '.fn-set-row-t{font-size:13.5px;font-weight:600;color:#1f2329;line-height:1.35}',
      '.fn-set-row-d{font-size:11.5px;color:#8a9099;margin-top:2px;line-height:1.5;word-break:break-word}',
      '.fn-set-row-r{display:flex;align-items:center;gap:8px;flex:0 0 auto;margin-left:auto}',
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
      '.fn-settings .msg:empty{display:none}',
      '.fn-settings .msg.ok{color:#0a8a52}',
      '.fn-settings .msg.err{color:#dc2626}',
      '.fn-settings .hint{font-size:11.5px;color:#8a9099;line-height:1.65;margin-top:6px}',
      '.fn-settings .hint code{background:#f1f3f6;padding:1px 5px;border-radius:5px;font-size:11px;color:#374151}',
      '.fn-settings input[type=text],.fn-settings input[type=password],.fn-settings input[type=number],.fn-settings input[type=date],.fn-settings input[type=search],.fn-settings select,.fn-settings textarea{border:1px solid #dfe3ea;border-radius:9px;padding:8px 10px;font-size:13px;color:#1f2329;background:#fff;outline:none;font-family:inherit;max-width:100%}',
      '.fn-settings input[type=text]:focus,.fn-settings input[type=password]:focus,.fn-settings input[type=number]:focus,.fn-settings input[type=date]:focus,.fn-settings select:focus,.fn-settings textarea:focus{border-color:#4c8df6;box-shadow:0 0 0 3px rgba(76,141,246,.13)}',
      '.fn-settings input[type=range]{accent-color:#4c8df6}',
      '.fn-settings input[type=checkbox]{accent-color:#4c8df6;width:16px;height:16px}',
      '.fn-settings .st-btn,.fn-settings .st-toggle{font-size:12.5px!important;padding:7px 12px!important;border-radius:9px!important;border:1px solid #dfe3ea!important;background:#fff!important;color:#374151!important;background-image:none!important;box-shadow:none!important;cursor:pointer;line-height:1.3}',
      '.fn-settings .st-btn:hover,.fn-settings .st-toggle:hover{border-color:#b9c4d4!important;background:#f7f9fc!important}',
      '.fn-settings .st-btn.on,.fn-settings .st-toggle.on{border-color:#4c8df6!important;color:#2563eb!important;background:#eaf2ff!important;font-weight:600}',
      '.fn-settings .fg-bg-panel{color:#1f2329}',
      '.fn-settings .fg-type{border-color:#dfe3ea;background:#fff;color:#374151}',
      '.fn-settings .fg-type.on{border-color:#4c8df6;color:#2563eb;background:#eaf2ff}',
      '.fn-settings .fg-row,.fn-settings .fg-wall{border-color:#e7eaf0;background:#fafbfc}',
      '.fn-settings .fg-msg.ok{color:#0a8a52}',
      '.fn-settings .fg-msg.err{color:#dc2626}',
      '.fn-set-field input,.fn-set-field select{width:100%;margin-top:8px}',
      '.fn-set-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:12px}',
      '.fn-set-grid2 .fn-set-row-t{font-size:12.5px;color:#374151}',
      '@media(max-width:640px){.fn-set-grid2{grid-template-columns:1fr}}',
      '.fn-set-inputrow{display:flex;align-items:center;gap:8px;margin-top:8px}',
      '.fn-set-inputrow input{flex:1;min-width:0;max-width:220px;margin-top:0!important}',
      '.fn-set-inputrow .unit{font-size:12px;color:#8a9099;flex:0 0 auto}',
      '.fn-settings .ops-kv{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:5px 0;color:#7b8494}',
      '.fn-settings .ops-kv b{color:#1f2329;font-weight:600;font-variant-numeric:tabular-nums}',
      '.fn-settings .ops-list{font-size:12px;color:#6b7280;line-height:1.75;word-break:break-all}',
      '.fn-settings .ops-list .ops-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dashed #eef0f4}',
      '.fn-settings .ops-list .ops-row:last-child{border-bottom:none}',
      '.fn-settings .ops-list .ops-row button{padding:4px 9px!important;font-size:11px!important;border-radius:7px!important;background:#fff!important;border:1px solid #dfe3ea!important;color:#374151!important}',
      '.fn-settings .ops-flag{margin-top:6px;font-size:11.5px;border-radius:8px;padding:6px 8px;line-height:1.6;border:1px solid #f5c2c0;background:#fdecea;color:#b42318}',
      '.fn-settings .ops-flag.warn{background:#fff6e0;border-color:#f0d08a;color:#8a5a00}',
      '.fn-settings .ops-flag.ok{background:#e9f7ee;border-color:#a9d9bb;color:#186a3b}',
      '.fn-settings .ops-pre{font-size:11.5px;line-height:1.7;background:#f7f8fa;border:1px solid #e7eaf0;color:#4b5563;padding:8px 10px;border-radius:8px;white-space:pre-wrap;margin-top:8px}',
      '.fn-settings .ops-sec-hint{font-size:11px;color:#8a9099;line-height:1.65;margin-top:6px}',
      '.fn-settings .pill{font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid #e1e5ec;background:#f1f3f6;color:#4b5563;white-space:nowrap;display:inline-flex;align-items:center;gap:5px}',
      '.fn-settings .pill.ok{color:#0a8a52;border-color:#a9d9bb;background:#e9f7ee}',
      '.fn-settings .pill.warn{color:#8a5a00;border-color:#f0d08a;background:#fff6e0}',
      '.fn-settings .pill.bad{color:#b42318;border-color:#f5c2c0;background:#fdecea}',
      '.fn-settings .pill .dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:#22c55e}',
      '.fn-settings .pill .dot.off{background:#9ca3af}',
      '.fn-settings .set-row{display:flex;align-items:center;gap:8px;margin:0}',
      '.fn-settings .set-actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}',
      '.fn-settings .set-actions button{flex:0 0 auto;padding:8px 13px;font-size:12.5px}',
      '.fn-settings .fn-set-body .msg,.fn-settings .fn-set-body .hint{margin-top:6px}',
      '.fn-settings .fn-set-btnrow .st-btn{font-size:12px!important;padding:6px 10px!important}',
      '@media(max-width:760px){#stMask{padding:0}#setModal{padding:0}.fn-settings{width:100vw;max-width:none;height:100dvh;max-height:100dvh;border-radius:0;flex-direction:column}.fn-set-side{width:100%;flex:0 0 auto;border-right:none;border-bottom:1px solid rgba(15,23,42,.07);padding:8px 10px 6px;gap:0;overflow:visible}.fn-set-search,.fn-set-user{display:none!important}.fn-set-nav{flex:0 0 auto;flex-direction:row;overflow-x:auto;overflow-y:hidden;margin:0 -2px;padding:0 2px 4px;gap:6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.fn-set-nav::-webkit-scrollbar{display:none}.fn-set-nav-item{flex:0 0 auto;width:auto;padding:7px 10px!important;gap:6px;font-size:12.5px!important;white-space:nowrap;border:1px solid transparent!important}.fn-set-nav-item.active{border-color:rgba(15,23,42,.08)!important}.fn-set-ico{width:22px;height:22px;flex-basis:22px;border-radius:6px;font-size:11px}.fn-set-main{flex:1;width:100%;min-height:0}.fn-set-head{height:46px;flex:0 0 46px;padding:0 48px;background:#fff;border-bottom:1px solid #eef0f4}.fn-set-title{font-size:15.5px}.fn-set-close{right:8px;width:34px;height:34px;font-size:24px!important}.fn-set-body,#setModal .set-body{flex:1;min-height:0;padding:10px 12px calc(24px + env(safe-area-inset-bottom))}.fn-set-sec-title{margin:12px 4px 6px}.fn-set-row{gap:10px;padding:12px;min-height:0}.fn-set-row-ico{width:32px;height:32px;flex-basis:32px;font-size:14px}.fn-set-row-r{flex-wrap:wrap}.fn-set-card-pad{padding:12px}}'
    ].join('');
    document.head.appendChild(st);
  })();

  /* ---------------- 设置面板 DOM（与 24h 页同结构） ---------------- */
  var mask = document.createElement('div');
  mask.id = 'stMask';
  mask.innerHTML = [
    '<div id="stPanel" class="fn-settings" data-full="1" role="dialog" aria-modal="true" aria-label="设置">',
    '  <aside class="fn-set-side">',
    '    <div class="fn-set-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="stSearch" type="text" placeholder="搜索" autocomplete="off"></div>',
    '    <nav class="fn-set-nav" id="stNav" aria-label="设置分类">',
    '      <button type="button" class="fn-set-nav-item active" data-pane="conn" data-title="连接与同步"><span class="fn-set-ico">🔗</span><span>连接与同步</span></button>',
    '      <button type="button" class="fn-set-nav-item" data-pane="appearance" data-title="外观"><span class="fn-set-ico orange">🎨</span><span>外观</span></button>',
    '      <button type="button" class="fn-set-nav-item" data-pane="run" data-title="运行与导入"><span class="fn-set-ico teal">⚙</span><span>运行与导入</span></button>',
    '      <button type="button" class="fn-set-nav-item" data-pane="data" data-title="数据与备份"><span class="fn-set-ico green">▤</span><span>数据与备份</span></button>',
    '      <button type="button" class="fn-set-nav-item" data-pane="about" data-title="关于与更新"><span class="fn-set-ico gray">ⓘ</span><span>关于与更新</span></button>',
    '    </nav>',
    '    <div class="fn-set-user"><span class="fn-set-ico" style="border-radius:50%">聚</span><div><b>聚焦 · 本地版</b><span id="stUserVer">数据只存在本机</span></div></div>',
    '  </aside>',
    '  <section class="fn-set-main">',
    '    <header class="fn-set-head"><div class="fn-set-title" id="stTitle">连接与同步</div><button type="button" class="fn-set-close" id="stClose" title="关闭" aria-label="关闭">×</button></header>',
    '    <div class="fn-set-body set-body" id="stBody">',

    '      <div class="fn-set-pane active" data-pane="conn">',
    '        <div class="fn-set-sec-title">连接</div>',
    '        <div class="fn-set-card">',
    '          <div class="fn-set-row set-row fn-set-field"><div class="fn-set-row-ico">🔑</div><div class="fn-set-row-main"><label class="fn-set-row-t" for="stKey">扶摇 API Key（可选）</label><div class="fn-set-row-d">扶摇 API Key，只保存在本机 data/config.json</div><input id="stKey" type="password" autocomplete="off" placeholder="粘贴你的 sk-fuyao-... Key"></div></div>',
    '          <div class="fn-set-row set-row fn-set-field"><div class="fn-set-row-ico">💻</div><div class="fn-set-row-main"><label class="fn-set-row-t" for="stPc">电脑服务地址</label><div class="fn-set-row-d">手机浏览器 / 静态站连接电脑服务时填写；同源访问可留空</div><input id="stPc" type="text" autocomplete="off" placeholder="http://192.168.1.5:8790"></div></div>',
    '          <div class="fn-set-row set-row fn-set-field" id="stApkRow" style="display:none"><div class="fn-set-row-ico">📦</div><div class="fn-set-row-main"><label class="fn-set-row-t" for="stApk">安装包地址</label><input id="stApk" type="text" autocomplete="off"></div></div>',
    '          <div class="fn-set-row" style="align-items:stretch"><div class="fn-set-row-ico green">✓</div><div class="fn-set-row-main"><div class="fn-set-row-t">保存连接设置</div><div class="set-actions"><button type="button" id="stSave">保存</button><button type="button" class="ghost" id="stUpdate" style="display:none">下载最新安装包</button></div><div class="msg" id="stMsg"></div><div class="hint" id="stInfo"></div></div></div>',
    '        </div>',
    '        <div class="fn-set-sec-title">数据同步</div>',
    '        <div class="fn-set-card" id="stCloudBox" style="display:block">',
    '          <div class="fn-set-row"><div class="fn-set-row-ico green">☁</div><div class="fn-set-row-main"><div class="fn-set-row-t">云端数据同步</div><div class="fn-set-row-d">把本机数据同步到云端 / 与电脑端同步</div><div class="set-actions"><button type="button" id="stCloudSyncBtn">立即同步</button></div><div class="msg" id="stCloudMsg"></div><div class="hint" id="stLanAddrBox" style="display:none;line-height:1.9"></div></div></div>',
    '        </div>',
    '      </div>',

    '      <div class="fn-set-pane" data-pane="appearance">',
    '        <div id="stThemeBox">',
    '          <div class="fn-set-sec-title">背景与壁纸</div>',
    '          <div class="fn-set-card" id="stSecBg"><div class="fn-set-card-pad"><div id="stBgMount"></div></div></div>',
    '          <div id="setThemeSlot"></div>',
    '          <div class="fn-set-sec-title">区块比例</div>',
    '          <div class="fn-set-card"><div class="fn-set-card-pad" id="stBlocks"></div></div>',
    '        </div>',
    '      </div>',

    '      <div class="fn-set-pane" data-pane="run">',
    '        <div class="fn-set-sec-title">运行状态</div>',
    '        <div class="fn-set-card" id="stRunStateBox" style="display:block">',
    '          <div class="fn-set-row"><div class="fn-set-row-ico teal">●</div><div class="fn-set-row-main"><div class="fn-set-row-t">服务状态</div><div class="fn-set-row-d">本机服务与自动记录</div><div style="margin-top:8px"><span class="pill" id="stStatePill"><span class="dot off"></span>加载中…</span></div><div class="set-row" id="stAutoRow" style="display:none;margin-top:10px;justify-content:space-between"><label for="stAutoToggle" class="auto-lbl" style="width:auto;flex:1 1 auto;font-size:12.5px;color:#374151">开机自启</label><label class="sw"><input type="checkbox" id="stAutoToggle"></label></div><div class="msg" id="stAutoMsg"></div></div></div>',
    '        </div>',
    '        <div class="fn-set-sec-title">历史分时导入</div>',
    '        <div class="fn-set-card" id="stMinuteImportBox" style="display:none">',
    '          <div class="fn-set-row" style="align-items:stretch"><div class="fn-set-row-ico purple">⏱</div><div class="fn-set-row-main"><div class="fn-set-row-t">通达信分时导入</div><div class="fn-set-row-d">从通达信 vipdoc 目录导入历史 1 分钟分时</div><div class="fn-set-field" style="margin-top:8px"><label class="fn-set-row-t" for="stMinPath">通达信目录</label><input id="stMinPath" type="text" placeholder="D:\\m\\TDX\\vipdoc" autocomplete="off" style="width:100%;margin-top:6px"></div><div class="fn-set-row" id="stMinAutoRow" style="padding:10px 0 0;border:none;min-height:0;justify-content:space-between"><label for="stMinAutoToggle" class="auto-lbl" style="width:auto;flex:1 1 auto;font-size:12.5px;color:#374151;cursor:pointer">每日自动导入</label><label class="sw"><input type="checkbox" id="stMinAutoToggle"></label></div><div class="msg" id="stMinAutoMsg"></div><label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#6b7280;cursor:pointer;margin-top:8px"><input type="checkbox" id="stMinForce" style="width:15px;height:15px;accent-color:#2f7bf6">覆盖已有缓存</label><div class="set-actions"><button type="button" id="stMinImportBtn">开始导入</button></div><div class="msg" id="stMinMsg"></div></div></div>',
    '        </div>',
    '        <div class="fn-set-sec-title">CSV 分时导入</div>',
    '        <div class="fn-set-card" id="stCsvImportBox" style="display:none">',
    '          <div class="fn-set-row" style="align-items:stretch"><div class="fn-set-row-ico teal">📄</div><div class="fn-set-row-main"><div class="fn-set-row-t">CSV 分时导入</div><div class="fn-set-row-d">表头支持中文/英文（代码/日期/时间/开/高/低/收/量/额），UTF-8、UTF-16 或 GBK 编码都行</div><div class="fn-set-field" style="margin-top:8px"><label class="fn-set-row-t" for="stCsvPath">CSV 路径</label><input id="stCsvPath" type="text" placeholder="E:\\路径\\分时.csv（也支持整个目录）" autocomplete="off" style="width:100%;margin-top:6px"></div><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px"><label class="fn-set-row-t" for="stCsvVolUnit" style="font-size:12.5px;color:#374151">成交量单位</label><select id="stCsvVolUnit" style="width:auto"><option value="share">股</option><option value="lot">手（×100）</option></select><label style="display:flex;align-items:center;gap:5px;font-size:12px;color:#6b7280;cursor:pointer"><input type="checkbox" id="stCsvForce" style="width:15px;height:15px;accent-color:#2f7bf6">覆盖已有/已归档</label></div><div class="set-actions"><button type="button" id="stCsvImportBtn">导入 CSV</button></div><div class="msg" id="stCsvMsg"></div><div class="ops-sec-hint">同一只票同一交易日已归档会跳过（勾「覆盖」强制重导）。</div></div></div>',
    '        </div>',
    '      </div>',

    '      <div class="fn-set-pane" data-pane="data">',
    '        <div class="fn-set-sec-title">数据保留策略（自定义天数 · 无上限）</div>',
    '        <div class="fn-set-card" id="stRetentionBox" style="display:none">',
    '          <div class="fn-set-row" style="align-items:flex-start"><div class="fn-set-row-ico orange">⏳</div><div class="fn-set-row-main"><div class="fn-set-row-t">保留天数由你定</div><div class="fn-set-row-d">填多少天就保留多少天，不设上限；备份超过保留天数会在下次备份时自动清理，分时超过保存天数自动归档。</div><div class="fn-set-grid2"><div class="fn-set-field"><label class="fn-set-row-t" for="stRetBackupDays">备份保留天数</label><div class="fn-set-inputrow"><input id="stRetBackupDays" type="number" min="1" step="1" inputmode="numeric" placeholder="500"><span class="unit">天</span></div></div><div class="fn-set-field"><label class="fn-set-row-t" for="stMinKeepDays">保存分时天数</label><div class="fn-set-inputrow"><input id="stMinKeepDays" type="number" min="1" step="1" inputmode="numeric" placeholder="60"><span class="unit">天（交易日）</span></div></div></div><div class="fn-set-row" id="stMinArchiveAutoRow" style="padding:12px 0 0;border:none;min-height:0;justify-content:space-between"><label for="stMinArchiveAutoToggle" class="auto-lbl" style="width:auto;flex:1 1 auto;font-size:12.5px;color:#374151;cursor:pointer">更早的分时数据自动按月归档</label><label class="sw"><input type="checkbox" id="stMinArchiveAutoToggle"></label></div><div class="set-actions"><button type="button" id="stStorageSaveBtn">保存保留策略</button><button type="button" class="ghost" id="stArchiveRunBtn">立即归档</button><button type="button" class="ghost" id="stStorageRefreshBtn">刷新</button></div><div class="msg" id="stStorageMsg"></div><div class="ops-sec-hint">分时保留 N 天内为 1 分钟原始日文件；更早按股票合并成按月 .json.gz（仍保留 1 分钟精度），看分时时自动回查归档。</div><div class="ops-list" id="stArchiveStatus" style="margin-top:4px"></div></div></div>',
    '        </div>',
    '        <div class="fn-set-sec-title">存储占用</div>',
    '        <div class="fn-set-card" id="stStorageBox" style="display:none"><div class="fn-set-card-pad"><div class="ops-kv"><span>数据总占用</span><b id="stStorageTotal">—</b></div><div class="ops-kv"><span>磁盘余量</span><b id="stStorageDisk">—</b></div><div class="ops-list" id="stStorageList">读取中…</div></div></div>',
    '        <div class="fn-set-sec-title">数据健康</div>',
    '        <div class="fn-set-card" id="stHealthBox" style="display:none"><div class="fn-set-card-pad"><div class="ops-kv"><span>体检状态</span><b id="stHealthState">—</b></div><div class="ops-list" id="stHealthList">读取中…</div><div class="ops-flag" id="stHealthFlag" style="display:none"></div><div class="ops-list" id="stHealthLogList" style="margin-top:6px"></div><div class="set-actions"><button type="button" class="ghost" id="stHealthRefreshBtn">重新体检</button></div></div></div>',
    '        <div class="fn-set-sec-title">备份与恢复</div>',
    '        <div class="fn-set-card" id="stBackupBox" style="display:none"><div class="fn-set-card-pad"><div class="ops-kv"><span>备份占用</span><b id="stBackupTotal">—</b></div><div class="ops-list" id="stBackupList">读取中…</div><div class="ops-pre" id="stRestorePreview"></div><div class="set-actions"><button type="button" class="ghost" id="stBackupNowBtn">立即备份</button><button type="button" id="stRestoreApplyBtn" style="display:none">确认恢复</button><button type="button" class="ghost" id="stRestoreCancelBtn" style="display:none">取消</button></div><div class="msg" id="stBackupMsg"></div><div class="ops-sec-hint">点「恢复」先预览会覆盖哪些文件，确认后自动生成一份「恢复前快照」再合并覆盖；备份里没有的现有新增文件不会删除。</div></div></div>',
    '      </div>',

    '      <div class="fn-set-pane" data-pane="about">',
    '        <div class="fn-set-sec-title">版本更新</div>',
    '        <div class="fn-set-card">',
    '          <div class="fn-set-row"><div class="fn-set-row-ico gray">📖</div><div class="fn-set-row-main"><div class="fn-set-row-t">使用说明</div><div class="fn-set-row-d">安装步骤、首次配置、页面功能、数据备份和常见问题（可离线查看）</div></div><div class="fn-set-row-r"><button type="button" class="ghost" onclick="location.href=\'manual.html\'">查看</button></div></div>',
    '          <div class="fn-set-row" id="stNoticeHistoryRow"><div class="fn-set-row-ico purple">🔔</div><div class="fn-set-row-main"><div class="fn-set-row-t">历史公告</div><div class="fn-set-row-d">回看往期系统公告与更新通知（已归档的公告也保留在这里）</div></div><div class="fn-set-row-r"><button type="button" class="ghost" id="stNoticeHistoryBtn">查看</button></div></div>',
    '          <div class="fn-set-row" id="stUpdateBox"><div class="fn-set-row-ico orange">↻</div><div class="fn-set-row-main"><div class="fn-set-row-t">检查新版本</div><div class="fn-set-row-d" id="stVerMsg">当前 v…</div></div><div class="fn-set-row-r"><button type="button" class="ghost" id="stCheckUpdate">检查更新</button></div></div>',
    '          <div class="fn-set-row"><div class="fn-set-row-ico gray">ℹ</div><div class="fn-set-row-main"><div class="fn-set-row-t">关于「聚焦」</div><div class="fn-set-row-d">A 股热榜复盘工具 · 数据只保存在你的电脑本机，仅供学习研究，不构成投资建议。</div></div></div>',
    '        </div>',
    '      </div>',

    '    </div>',
    '  </section>',
    '</div>'
  ].join('');
  function mountNow() {
    if (!document.body || document.getElementById('stMask')) return;
    document.body.appendChild(mask);
    initPanel();
  }
  if (document.body) mountNow();
  else document.addEventListener('DOMContentLoaded', mountNow);

  function showPane(pane) {
    if (!pane) return;
    var nav = $('stNav'); if (!nav) return;
    var found = false;
    Array.prototype.forEach.call(nav.querySelectorAll('.fn-set-nav-item'), function (b) {
      var on = b.getAttribute('data-pane') === pane;
      b.classList.toggle('active', on);
      if (on) {
        found = true;
        var t = b.getAttribute('data-title') || b.textContent || '';
        if ($('stTitle')) $('stTitle').textContent = t;
      }
    });
    if (!found) return;
    Array.prototype.forEach.call(mask.querySelectorAll('.fn-set-pane'), function (p) {
      p.classList.toggle('active', p.getAttribute('data-pane') === pane);
    });
    if ($('stBody')) $('stBody').scrollTop = 0;
    if (pane === 'conn') loadConnPane();
    else if (pane === 'appearance') refreshAppearance();
    else if (pane === 'run') { loadRunStatus(); loadMinuteImport(); }
    else if (pane === 'data') refreshOps();
    else if (pane === 'about') setVersionLine();
  }

  function closeSt() {
    mask.classList.remove('open');
    mask.style.display = 'none';
    document.body.style.overflow = '';
  }

  function openSt(pane) {
    if (window.fuyaoLoadFonts) { try { window.fuyaoLoadFonts(); } catch (e) {} }
    ensureAppearance();
    mask.classList.add('open');
    mask.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    if ($('stUserVer')) {
      var vv = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
      if (vv) $('stUserVer').textContent = '本地数据 · v' + vv;
    }
    // 恢复导航搜索隐藏状态
    var s = $('stSearch'); if (s) { s.value = ''; Array.prototype.forEach.call(mask.querySelectorAll('.fn-set-nav-item'), function (b) { b.hidden = false; }); }
    showPane(pane || 'conn');
  }
  window.FuyaoOpenSettings = openSt;
  window.fuyaoOpenStSettings = openSt;

  /* ---------------- 外观：背景 / 字体 / 区块比例 ---------------- */
  var appearanceReady = false;
  function ensureAppearance() {
    if (appearanceReady) return;
    appearanceReady = true;
    if (window.FuyaoBg && $('stBgMount')) {
      try { window.FuyaoBg.mount($('stBgMount')); } catch (e) {}
    }
    // 兜底字体控件：页面没加载 shared-theme-ui（如笔记页）时自己渲染同一套字体/字号
    setTimeout(function () {
      var slot = $('setThemeSlot');
      if (!slot || slot.querySelector('#setFontSec')) return;
      var t = {};
      try { t = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
      var fonts = [
        { n: '跟随系统', v: '' },
        { n: '微软雅黑', v: 'Microsoft YaHei,"微软雅黑",sans-serif' },
        { n: '黑体', v: 'SimHei,"黑体",sans-serif' },
        { n: '宋体', v: 'SimSun,"宋体",serif' },
        { n: '楷体', v: 'KaiTi,"楷体",serif' }
      ];
      var sizes = [
        { n: '10px', v: 0.75 }, { n: '12px', v: 0.88 }, { n: '14px', v: 1 }, { n: '16px', v: 1.12 },
        { n: '18px', v: 1.25 }, { n: '20px', v: 1.4 }, { n: '22px', v: 1.55 }
      ];
      var fbtns = fonts.map(function (o) {
        return '<button type="button" class="st-btn' + ((t.fontFamily || '') === o.v ? ' on' : '') + '" data-st-font="' + encodeURIComponent(o.v) + '">' + o.n + '</button>';
      }).join('');
      var sbtns = sizes.map(function (o) {
        return '<button type="button" class="st-btn' + ((t.fontSize != null ? t.fontSize : 1) === o.v ? ' on' : '') + '" data-st-size="' + o.v + '">' + o.n + '</button>';
      }).join('');
      var box = document.createElement('div');
      box.id = 'setFontSec';
      box.innerHTML = '<div class="fn-set-sec-title" style="margin-top:16px">字体与样式</div><div class="fn-set-card">' +
        '<div class="fn-set-row"><div class="fn-set-row-ico purple">字</div><div class="fn-set-row-main"><div class="fn-set-row-t">字体</div><div class="fn-set-row-d">全站统一字体</div><div class="fn-set-btnrow">' + fbtns + '</div></div></div>' +
        '<div class="fn-set-row"><div class="fn-set-row-ico">Aa</div><div class="fn-set-row-main"><div class="fn-set-row-t">字号</div><div class="fn-set-row-d">全站文字缩放比例</div><div class="fn-set-btnrow">' + sbtns + '</div></div></div>' +
        '</div>';
      slot.appendChild(box);
      box.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('.st-btn') : null;
        if (!b) return;
        var th = {};
        try { th = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (err) {}
        if (b.hasAttribute('data-st-font')) th.fontFamily = decodeURIComponent(b.getAttribute('data-st-font'));
        if (b.hasAttribute('data-st-size')) th.fontSize = +b.getAttribute('data-st-size');
        try { localStorage.setItem(KEY, JSON.stringify(th)); } catch (err) {}
        // 立即应用（页面有 shared-theme-ui 时由 storage 事件同步全站）
        document.documentElement.style.setProperty('--font-family-override', th.fontFamily || '');
        if (th.fontFamily) document.body.classList.add('st-font-custom'); else document.body.classList.remove('st-font-custom');
        var fs = th.fontSize != null ? th.fontSize : 1;
        document.documentElement.style.setProperty('--font-scale', fs);
        document.body.style.removeProperty('zoom');
        if (window.FuyaoApplyFontScale) window.FuyaoApplyFontScale(fs);
        try { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: JSON.stringify(th) })); } catch (err) {}
        Array.prototype.forEach.call(box.querySelectorAll('[data-st-font]'), function (x) {
          x.classList.toggle('on', decodeURIComponent(x.getAttribute('data-st-font')) === (th.fontFamily || ''));
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-st-size]'), function (x) {
          x.classList.toggle('on', +x.getAttribute('data-st-size') === fs);
        });
      });
    }, 80);
  }
  function refreshAppearance() {
    ensureAppearance();
    if (window.FuyaoBlockResize && window.FuyaoBlockResize.renderControls) {
      try { window.FuyaoBlockResize.renderControls(); } catch (e) {}
    }
    if (window.FuyaoBg && $('stBgMount') && !$('stBgMount').children.length) {
      try { window.FuyaoBg.mount($('stBgMount')); } catch (e) {}
    }
  }

  /* ---------------- 连接与同步 ---------------- */
  var connLoaded = false;
  function loadConnPane() {
    if ($('stPc') && !$('stPc').value) {
      try { $('stPc').value = localStorage.getItem('fuyao_pc_base') || ''; } catch (e) {}
    }
    var vv = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
    if ($('stInfo') && !$('stInfo').textContent) $('stInfo').textContent = '本机记录读取中…';
    j('/api/records?limit=1').then(function (r) {
      if ($('stInfo')) $('stInfo').textContent = '本机现有 ' + ((r && r.total) || 0) + ' 条记录 · 版本 v' + (vv || '—');
    }).catch(function () {
      if ($('stInfo')) $('stInfo').textContent = window.Native ? '' : '未连接本机服务';
    });
    if (!connLoaded) {
      connLoaded = true;
      $('stSave').addEventListener('click', async function () {
        var pcVal = ($('stPc').value || '').trim().replace(/\/+$/, '');
        try {
          if (pcVal) localStorage.setItem('fuyao_pc_base', pcVal);
          else localStorage.removeItem('fuyao_pc_base');
        } catch (e) {}
        var k = ($('stKey').value || '').trim();
        if (!k) { setM($('stMsg'), pcVal ? '已保存 · 接口走 ' + pcVal : '已保存', 'ok'); return; }
        setM($('stMsg'), '校验 Key 中…');
        try {
          var r = await postJson('/api/key', { key: k });
          if (r && r.ok) { $('stKey').value = ''; setM($('stMsg'), 'Key 校验通过，已保存', 'ok'); }
          else setM($('stMsg'), 'Key 校验失败：' + ((r && r.error) || '未知错误'), 'err');
        } catch (e) { setM($('stMsg'), '保存失败：' + (e && e.message ? e.message : e), 'err'); }
      });
      $('stUpdate').addEventListener('click', function () { try { window.open(DOWNLOAD_URL, '_blank', 'noopener'); } catch (e) {} });
      $('stCloudSyncBtn').addEventListener('click', async function () {
        var btn = $('stCloudSyncBtn'); if (btn.disabled) return;
        btn.disabled = true; setM($('stCloudMsg'), '正在从云端同步…');
        try {
          var r = await postJson('/api/cloud/sync', {});
          if (!r) setM($('stCloudMsg'), '没有拿到同步结果', 'err');
          else if (r.busy) setM($('stCloudMsg'), r.message || '已有同步在进行');
          else if (r.ok === false || r.error) setM($('stCloudMsg'), '同步失败：' + (r.error || '未知错误'), 'err');
          else setM($('stCloudMsg'), '云端 ' + (r.cloudTotal || 0) + ' 条：本机已有 ' + (r.alreadyHave || 0) + ' · 新增 ' + (r.added || 0) + ' · 跳过 ' + (r.skipped || 0), 'ok');
        } catch (e) { setM($('stCloudMsg'), '同步失败：' + (e && e.message ? e.message : e), 'err'); }
        btn.disabled = false;
      });
    }
  }

  /* ---------------- 运行与导入 ---------------- */
  var runLoaded = false;
  var autoBusy = false;
  function loadRunStatus() {
    j('/api/status').then(function (s) {
      if (!s || !s.ok) return;
      var pill = $('stStatePill');
      if (pill) {
        if (!s.configured) { pill.className = 'pill bad'; pill.innerHTML = '<span class="dot off"></span>未配置 Key，自动记录未启动'; }
        else if (s.autoCapture === false) { pill.className = 'pill warn'; pill.innerHTML = '<span class="dot off"></span>自动记录已暂停'; }
        else if (s.autoCatchUp) { pill.className = 'pill ok'; pill.innerHTML = '<span class="dot on"></span>运行中 · 整点抓取 + 自动补抓'; }
        else { pill.className = 'pill ok'; pill.innerHTML = '<span class="dot on"></span>运行中 · 每小时自动抓取'; }
      }
      var row = $('stAutoRow');
      var can = s.autostartSupported === true && !window.Native;
      if (row) row.style.display = can ? 'flex' : 'none';
      var tg = $('stAutoToggle');
      if (can && tg && !autoBusy) tg.checked = !!s.autostart;
      if ($('stUserVer') && s.version) $('stUserVer').textContent = '本地数据 · v' + s.version;
    }).catch(function () {});
    if (!runLoaded) {
      runLoaded = true;
      if ($('stAutoToggle')) $('stAutoToggle').addEventListener('change', async function (e) {
        var tg = e.target, want = tg.checked;
        if (autoBusy) return;
        autoBusy = true; tg.disabled = true; setM($('stAutoMsg'), '');
        try {
          var r = await postJson('/api/autostart', { enabled: want });
          if (!r || !r.ok) { tg.checked = !want; setM($('stAutoMsg'), (r && r.error) || '设置失败', 'err'); }
          else tg.checked = !!r.enabled;
        } catch (err) { tg.checked = !want; setM($('stAutoMsg'), '设置失败：' + (err && err.message ? err.message : err), 'err'); }
        autoBusy = false; tg.disabled = false;
      });
    }
  }

  /* 通达信分时导入 */
  var minInited = false, minPollTimer = null;
  function loadMinuteImport() {
    var box = $('stMinuteImportBox');
    if (!box || minInited) return;
    if (!IS_LOCAL_DESKTOP) return;
    minInited = true;
    var inp = $('stMinPath'), btn = $('stMinImportBtn'), forceEl = $('stMinForce');
    var autoEl = $('stMinAutoToggle'), autoMsgEl = $('stMinAutoMsg'), autoBusy = false;
    function setM2(t, k) { setM($('stMinMsg'), t, k); }
    function setA(t, k) { setM(autoMsgEl, t, k); }
    function fmtD(d) { return (d && d.length === 8) ? (d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8)) : ''; }
    function renderAuto(a) {
      if (!a || !autoEl) return;
      autoEl.checked = !!a.enabled;
      if (a.path && !inp.value) inp.value = a.path;
      if (a.error) { setA('自动导入失败：' + a.error, 'err'); return; }
      if (!a.enabled) { setA(''); return; }
      if (a.lastAt && a.lastDate) setA('已开启 · 最新 ' + fmtD(a.lastDate) + (a.lastWritten ? ' · 上次新增 ' + a.lastWritten + ' 日' : ''), 'ok');
      else setA('已开启 · 等待检测', '');
    }
    function renderSt(st) {
      if (!st || st.ok === false) return false;
      box.style.display = 'block';
      if (st.running) {
        setM2('导入中 ' + st.done + '/' + st.total + ' · 写入 ' + st.written + ' · 跳过 ' + st.skipped);
        btn.disabled = true; btn.textContent = '导入中…';
        return true;
      }
      btn.disabled = false; btn.textContent = '开始导入';
      if (st.summary) {
        var s = st.summary;
        var range = s.firstDate ? ' · ' + fmtD(s.firstDate) + '～' + fmtD(s.lastDate) : '';
        setM2('完成：新增 ' + s.written + ' · 跳过 ' + s.skipped + (s.errors ? ' · 错误 ' + s.errors : '') + range, s.errors ? 'err' : 'ok');
      }
      return false;
    }
    function pollMin() {
      minPollTimer = null;
      j('/api/minute/import/status').then(function (st) {
        if (!st || !st.ok || typeof st.total !== 'number') { box.style.display = 'none'; return; }
        if (st.auto) renderAuto(st.auto);
        if (renderSt(st)) minPollTimer = setTimeout(pollMin, 800);
      }).catch(function () {});
    }
    try { inp.value = localStorage.getItem('fuyao_min_path') || ''; } catch (e) {}
    if (autoEl) autoEl.addEventListener('change', async function () {
      if (autoBusy) return;
      var want = autoEl.checked, p = (inp.value || '').trim();
      autoBusy = true; autoEl.disabled = true; setA('');
      if (want && p) { try { localStorage.setItem('fuyao_min_path', p); } catch (e) {} }
      var r = await postJson('/api/minute/import/auto', { enabled: want, path: p });
      autoBusy = false; autoEl.disabled = false;
      if (!r || !r.ok) { autoEl.checked = !want; setA((r && r.error) || '设置失败', 'err'); if (want && !p) inp.focus(); return; }
      if (r.auto) renderAuto(r.auto);
      if (r.auto && r.auto.enabled) { if (minPollTimer) clearTimeout(minPollTimer); minPollTimer = setTimeout(pollMin, 800); }
    });
    btn.addEventListener('click', async function () {
      var p = (inp.value || '').trim();
      if (!p) { setM2('请填写通达信 vipdoc 目录', 'err'); inp.focus(); return; }
      try { localStorage.setItem('fuyao_min_path', p); } catch (e) {}
      btn.disabled = true; btn.textContent = '导入中…'; setM2('准备中…');
      var r = await postJson('/api/minute/import', { path: p, force: !!(forceEl && forceEl.checked) });
      if (!r || !r.ok) { btn.disabled = false; btn.textContent = '开始导入'; setM2((r && r.error) || '启动导入失败', 'err'); return; }
      if (r.status) renderSt(r.status);
      if (minPollTimer) clearTimeout(minPollTimer);
      minPollTimer = setTimeout(pollMin, 500);
    });
    pollMin();
  }

  /* ---------------- 数据与备份（健康 / 存储 / 保留策略 / 备份恢复 / CSV） ---------------- */
  var opsInited = false;
  var opsPollTimer = null;
  function parseDayInput(v) {
    v = String(v == null ? '' : v).trim();
    if (!/^\d+$/.test(v)) return NaN;
    var n = Number(v);
    return (Number.isFinite(n) && n >= 1 && n <= 9007199254740991) ? n : NaN;
  }
  function renderStorage(r) {
    if (!r || !r.ok) return;
    if ($('stRetentionBox')) $('stRetentionBox').style.display = 'block';
    $('stStorageBox').style.display = 'block';
    $('stBackupBox').style.display = 'block';
    var computing = !!r.computing && !(r.dirs && r.dirs.length);
    $('stStorageTotal').textContent = computing ? '统计中…' : (fmtBytes(r.totalBytes) + ' · ' + fmtNum(r.totalFiles) + ' 个文件' + (r.refreshing ? ' · 后台刷新中…' : ''));
    var d = r.disk;
    $('stStorageDisk').textContent = d ? ('剩余 ' + d.freeGB + ' GB / 共 ' + d.totalGB + ' GB' + (d.usedPct != null ? '（已用 ' + d.usedPct + '%）' : '')) : '—';
    var keys = ['minute', 'records', 'limit', 'limit-hourly', 'backups', 'minute-archive'];
    var rows = (r.dirs || []).filter(function (x) { return x.files > 0 || keys.indexOf(x.key) >= 0; });
    $('stStorageList').innerHTML = computing
      ? '<div class="ops-row"><span>正在统计目录占用（首次约几十秒，完成后自动更新）…</span><b>—</b></div>'
      : rows.map(function (x) {
        return '<div class="ops-row"><span>' + esc(x.label) + (x.minDate ? ' <span style="opacity:.6">' + esc(x.minDate) + ' ~ ' + esc(x.maxDate) + '</span>' : '') + '</span><b>' + fmtBytes(x.bytes) + ' · ' + fmtNum(x.files) + '</b></div>';
      }).join('');
    var kd = $('stMinKeepDays');
    if (kd && document.activeElement !== kd) kd.value = (r.policy && r.policy.minuteKeepDays) || 60;
    var au = $('stMinArchiveAutoToggle');
    if (au) au.checked = !!(r.policy && r.policy.minuteArchiveAuto);
    var bk = r.backup || {};
    var bdInp = $('stRetBackupDays');
    if (bdInp && document.activeElement !== bdInp) bdInp.value = bk.keep || 500;
    var ma = r.minuteArchive || {};
    var lines = [];
    if (ma.running) lines.push('归档进行中…');
    else if (ma.plan) {
      var p = ma.plan;
      if (p.oldFiles) lines.push('待归档：' + p.oldFiles + ' 个日文件（' + ((p.oldDates || [])[0] || '') + ' ~ ' + ((p.oldDates || [])[p.oldDates.length - 1] || '') + '，' + fmtBytes(p.oldBytes) + '）→ ' + p.archiveFiles + ' 个按月归档');
      else lines.push('没有超过 ' + p.keepDays + ' 个交易日的旧分时（共 ' + p.totalDates + ' 个交易日' + (p.minDate ? '，' + p.minDate + ' ~ ' + p.maxDate : '') + '）');
    }
    if (ma.planError) lines.push('计划计算失败：' + ma.planError);
    if (ma.summary && ma.summary.filesArchived != null) {
      var s = ma.summary;
      lines.push('上次归档：' + s.filesArchived + ' 个日文件 → ' + s.archiveFiles + ' 个按月归档，' + fmtBytes(s.bytesBefore) + ' → ' + fmtBytes(s.bytesAfter) + '，省 ' + fmtBytes(s.savedBytes) + (s.errors ? '，错误 ' + s.errors : ''));
    }
    $('stArchiveStatus').innerHTML = lines.map(function (x) { return '· ' + esc(x); }).join('<br>');
    $('stBackupTotal').textContent = (bk.count || 0) + ' 份 / ' + fmtBytes(bk.totalBytes) + '（保留近 ' + (bk.keep || 500) + ' 天，可自定义无上限）';
    var list = bk.list || [];
    if (!list.length) $('stBackupList').innerHTML = '暂无备份（每天自动备份 1 次，也可点「立即备份」）';
    else $('stBackupList').innerHTML = list.slice(0, 10).map(function (b) {
      return '<div class="ops-row"><span>' + esc(b.name) + ' <span style="opacity:.6">' + fmtBytes(b.bytes) + '</span></span><button class="ghost" data-st-restore="' + esc(b.name) + '">恢复</button></div>';
    }).join('');
  }
  async function loadStorage(force) {
    if (!$('stStorageBox')) return null;
    try {
      var r = await j('/api/storage' + (force ? '?refresh=1' : ''));
      if (!r || !r.ok) return null;
      renderStorage(r);
      if (r.computing || r.refreshing) {
        if (opsPollTimer) clearTimeout(opsPollTimer);
        opsPollTimer = setTimeout(function () { opsPollTimer = null; loadStorage(false); }, 1500);
      }
      return r;
    } catch (e) { return null; }
  }
  async function loadRetention() {
    try {
      var r = await j('/api/retention');
      if (!r || !r.ok) return;
      var bd = $('stRetBackupDays');
      if (bd && document.activeElement !== bd && r.backupKeepDays != null) bd.value = r.backupKeepDays;
      var md = $('stMinKeepDays');
      if (md && document.activeElement !== md && r.minuteKeepDays != null) md.value = r.minuteKeepDays;
      var au = $('stMinArchiveAutoToggle');
      if (au && r.minuteArchiveAuto != null) au.checked = !!r.minuteArchiveAuto;
    } catch (e) {}
  }
  async function loadHealth(force) {
    var box = $('stHealthBox'); if (!box) return;
    try {
      var r = await j('/api/data-health' + (force ? '?fresh=1' : ''));
      if (!r || !r.ok) return;
      box.style.display = 'block';
      var stEl = $('stHealthState');
      var isOk = r.status === 'ok';
      stEl.innerHTML = '<span class="ops-state' + (isOk ? '' : ' warn') + '"><i></i>' + (isOk ? '正常' : '有异常') + '</span>';
      var cov = r.coverage7d || {};
      $('stHealthList').innerHTML =
        '<div class="ops-kv"><span>热榜记录</span><b>' + fmtNum(r.recordCount) + ' 条 · 损坏 ' + fmtNum(r.badRecords) + '</b></div>' +
        '<div class="ops-kv"><span>时点连板快照</span><b>' + fmtNum(r.hourlyCount) + ' 档 · 损坏 ' + fmtNum(r.badHourly) + '</b></div>' +
        '<div class="ops-kv"><span>近 7 天整点覆盖</span><b>' + (cov.coverage != null ? cov.coverage + '%（' + (cov.covered || 0) + '/' + (cov.total || 0) + '）' : '—') + '</b></div>' +
        '<div class="ops-kv"><span>缺整点快照</span><b>' + fmtNum(r.hourlyMissing) + ' 档（盘前 09:00 预期 ' + fmtNum(r.hourlyMissingPreopen) + ' · 异常 ' + fmtNum(r.hourlyMissingSignificant) + '）</b></div>' +
        '<div class="ops-kv"><span>体检耗时</span><b>' + (r.elapsedMs || 0) + ' ms' + (r.cached ? ' · 命中缓存' : '') + '</b></div>';
      var flag = $('stHealthFlag');
      var sigSamples = (r.hourlyMissingSignificantSample || []).join('、');
      if (r.badRecords || r.badHourly) {
        flag.style.display = 'block'; flag.className = 'ops-flag';
        flag.textContent = '⛔ 发现损坏文件：坏记录 ' + r.badRecords + ' 个' + (r.badHourly ? '、坏时点快照 ' + r.badHourly + ' 个' : '') + '。建议在「备份与恢复」里从最近一份正常备份恢复。';
      } else if (r.hourlyMissingSignificant) {
        flag.style.display = 'block'; flag.className = 'ops-flag warn';
        flag.textContent = '⚠️ 非盘前缺整点快照 ' + r.hourlyMissingSignificant + ' 档' + (sigSamples ? '：' + sigSamples + '（该时刻 THS 涨停池为空，不影响热榜）' : '');
      } else if (r.hourlyMissingPreopen) {
        flag.style.display = 'block'; flag.className = 'ops-flag ok';
        flag.textContent = '✅ 盘前 09:00 档缺时点快照属正常（集合竞价前涨停池为空），不计异常。';
      } else flag.style.display = 'none';
      try {
        var hl = await j('/api/health-log?days=7');
        if (hl && hl.ok) {
          var bits = [];
          var ca = hl.checkAll;
          if (ca && ca.at) bits.push('代码体检（check-all）：' + (ca.ok ? '✅ 通过' : '❌ 未通过') + ' · ' + String(ca.at).replace('T', ' ').slice(0, 19));
          var logs = hl.logs || [];
          if (logs.length) {
            var last = logs[logs.length - 1];
            bits.push('每日巡检：近 ' + logs.length + ' 天有记录，最近 ' + last.date + ' ' + (last.status === 'ok' ? '✅ 正常' : '⚠️ 异常'));
          } else bits.push('每日巡检：交易日 15:10 起自动落盘体检结果，暂无记录');
          $('stHealthLogList').innerHTML = bits.map(function (x) { return '· ' + esc(x); }).join('<br>');
        }
      } catch (e) {}
    } catch (e) {}
  }
  var archivePolling = false;
  async function pollArchive() {
    if (archivePolling) return;
    archivePolling = true;
    try {
      for (var i = 0; i < 1200; i++) {
        await new Promise(function (res) { setTimeout(res, 1500); });
        var st = null;
        try { st = await j('/api/minute/archive/status'); } catch (e) {}
        if (!st || !st.ok) continue;
        if (st.running) { if ($('stArchiveStatus')) $('stArchiveStatus').textContent = '· 归档中：' + (st.groupsDone || 0) + '/' + (st.groupsTotal || 0) + ' 组 · 已并入 ' + fmtNum(st.filesArchived) + ' 个日文件'; continue; }
        if (st.summary) {
          var s = st.summary;
          setM($('stStorageMsg'), (s.errors ? '完成（有错误）' : '✔ 归档完成') + '：' + s.filesArchived + ' 个日文件 → ' + s.archiveFiles + ' 个按月归档，省 ' + fmtBytes(s.savedBytes) + (s.errors ? '，错误 ' + s.errors : ''), s.errors ? 'err' : 'ok');
        } else if (st.lastError) setM($('stStorageMsg'), '归档失败：' + st.lastError, 'err');
        loadStorage(true); loadHealth(true);
        return;
      }
    } finally { archivePolling = false; }
  }
  var restorePick = '';
  function resetRestore() {
    restorePick = '';
    if ($('stRestorePreview')) $('stRestorePreview').style.display = 'none';
    if ($('stRestoreApplyBtn')) $('stRestoreApplyBtn').style.display = 'none';
    if ($('stRestoreCancelBtn')) $('stRestoreCancelBtn').style.display = 'none';
  }
  async function previewRestore(name) {
    resetRestore();
    var pv = $('stRestorePreview');
    pv.style.display = 'block'; pv.textContent = '正在解包预览 ' + name + ' …';
    $('stRestoreCancelBtn').style.display = '';
    setM($('stBackupMsg'), '');
    var r = await postJson('/api/backup/restore', { name: name });
    if (!r || !r.ok) { pv.textContent = '预览失败：' + ((r && r.error) || '未知错误'); return; }
    restorePick = name;
    var c = r.counts || {}, d = r.diff || {};
    function line(label, x) {
      var dd = d[x] || {};
      return label + '：备份 ' + (c[x] || 0) + ' 个｜将覆盖 ' + (dd.overwrite || 0) + ' · 新增 ' + (dd.added || 0) + ' · 现有但备份没有 ' + (dd.currentOnly || 0) + '（保留不动）';
    }
    var out = [];
    out.push('备份：' + name + '（' + r.backupMB + ' MB' + (r.backupDate ? '，' + r.backupDate : '') + '）');
    out.push('包含：' + (r.parts || []).join('、'));
    out.push(line('热榜记录', 'records') + (d.records && d.records.backupLatest ? '\n    备份最新 ' + d.records.backupLatest + ' ／ 当前最新 ' + (d.records.currentLatest || '—') : ''));
    out.push(line('连板收盘快照', 'limit'));
    out.push(line('时点连板快照', 'hourly'));
    out.push('概念缓存 ' + (c.concepts || 0) + ' 个' + (r.config ? '｜config.json：' + (r.config.hasApiKey ? '含 API Key（' + (r.config.keyHint || '') + '）' : '不含 API Key') : ''));
    out.push(''); out.push('确认后：先自动打一份「恢复前快照」，再把备份合并覆盖写回（不删除备份里没有的现有文件）。');
    pv.textContent = out.join('\n');
    $('stRestoreApplyBtn').style.display = '';
  }
  function refreshOps() {
    if (!IS_LOCAL_DESKTOP) {
      // 非本机桌面服务（App/静态站）不显示运营面板
      if ($('stRetentionBox')) $('stRetentionBox').style.display = 'none';
      if ($('stStorageBox')) $('stStorageBox').style.display = 'none';
      if ($('stHealthBox')) $('stHealthBox').style.display = 'none';
      if ($('stBackupBox')) $('stBackupBox').style.display = 'none';
      return;
    }
    loadHealth(false);
    loadRetention();
    loadStorage(false).then(function (r) {
      if (r && r.minuteArchive && r.minuteArchive.running) pollArchive();
    });
    if ($('stCsvImportBox')) $('stCsvImportBox').style.display = 'block';
  }
  function initOps() {
    if (opsInited) return;
    opsInited = true;
    if (!IS_LOCAL_DESKTOP) return;
    $('stStorageRefreshBtn').addEventListener('click', function () { setM($('stStorageMsg'), '统计中…'); loadRetention(); loadStorage(true); });
    $('stStorageSaveBtn').addEventListener('click', async function () {
      var bd = parseDayInput($('stRetBackupDays') && $('stRetBackupDays').value);
      if (!isFinite(bd)) { setM($('stStorageMsg'), '备份保留天数请填 ≥1 的整数（自定义，无上限）', 'err'); return; }
      var md = parseDayInput($('stMinKeepDays') && $('stMinKeepDays').value);
      if (!isFinite(md)) { setM($('stStorageMsg'), '保存分时天数请填 ≥1 的整数（自定义，无上限）', 'err'); return; }
      var auto = !!$('stMinArchiveAutoToggle').checked;
      setM($('stStorageMsg'), '正在保存保留策略…');
      try {
        var r = await postJson('/api/retention', { backupKeepDays: bd, minuteKeepDays: md, minuteArchiveAuto: auto });
        if (!r || !r.ok) { setM($('stStorageMsg'), '保存失败：' + ((r && r.error) || '未知错误'), 'err'); return; }
        setM($('stStorageMsg'), '✔ 保留策略已保存：备份保留近 ' + (r.backupKeepDays != null ? r.backupKeepDays : bd) + ' 天' + (r.pruned ? '（已自动清理过期备份 ' + r.pruned + ' 份）' : '') + ' · 分时保存近 ' + (r.minuteKeepDays != null ? r.minuteKeepDays : md) + ' 天（交易日） · ' + (auto ? '自动' : '不自动') + '按月归档', 'ok');
        loadStorage(true); loadRetention();
      } catch (e) { setM($('stStorageMsg'), '保存失败：' + (e && e.message ? e.message : e), 'err'); }
    });
    $('stArchiveRunBtn').addEventListener('click', async function () {
      var raw = ($('stMinKeepDays') && $('stMinKeepDays').value) || '';
      var body = { auto: !!$('stMinArchiveAutoToggle').checked };
      if (String(raw).trim() !== '') {
        var days = parseDayInput(raw);
        if (!isFinite(days)) { setM($('stStorageMsg'), '保存分时天数请填 ≥1 的整数（自定义，无上限）', 'err'); return; }
        body.keepDays = days;
      }
      setM($('stStorageMsg'), '正在启动归档…');
      var r = await postJson('/api/minute/archive', body);
      if (!r || !r.ok) { setM($('stStorageMsg'), '归档启动失败：' + ((r && r.error) || '未知错误'), 'err'); return; }
      setM($('stStorageMsg'), '归档已启动（并入月归档并校验通过后才删除日文件）…');
      pollArchive();
    });
    $('stHealthRefreshBtn').addEventListener('click', function () { $('stHealthState').textContent = '体检中…'; loadHealth(true); });
    $('stBackupList').addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-st-restore]') : null;
      if (!b) return;
      previewRestore(b.getAttribute('data-st-restore'));
    });
    $('stRestoreCancelBtn').addEventListener('click', function () { resetRestore(); setM($('stBackupMsg'), ''); });
    $('stRestoreApplyBtn').addEventListener('click', async function () {
      if (!restorePick) return;
      var name = restorePick;
      if (!window.confirm('确认从备份 ' + name + ' 恢复？\n会先自动打一份恢复前快照，再合并覆盖现有数据。')) return;
      var btn = $('stRestoreApplyBtn');
      btn.disabled = true; btn.textContent = '恢复中…'; setM($('stBackupMsg'), '正在恢复（生成安全快照 → 解包校验 → 合并写回）…');
      var r = await postJson('/api/backup/restore', { name: name, apply: true });
      btn.disabled = false; btn.textContent = '确认恢复';
      if (!r || !r.ok) { setM($('stBackupMsg'), '恢复失败：' + ((r && r.error) || '未知错误'), 'err'); return; }
      resetRestore();
      setM($('stBackupMsg'), '✔ 已恢复 ' + r.copiedFiles + ' 个文件（恢复前快照：' + r.safetySnapshot + '）', 'ok');
      loadStorage(true); loadHealth(true);
    });
    $('stBackupNowBtn').addEventListener('click', async function () {
      var btn = $('stBackupNowBtn');
      btn.disabled = true; setM($('stBackupMsg'), '正在备份…');
      var r = await postJson('/api/backup', {});
      if (!r || !r.ok) { btn.disabled = false; setM($('stBackupMsg'), '备份启动失败：' + ((r && r.error) || '未知错误'), 'err'); return; }
      for (var i = 0; i < 80; i++) {
        await new Promise(function (res) { setTimeout(res, 1500); });
        var s = null;
        try { s = await j('/api/storage'); } catch (e) {}
        if (s && s.ok && s.backup && !s.backup.running) { btn.disabled = false; renderStorage(s); setM($('stBackupMsg'), '✔ 备份完成：' + (s.backup.last || ''), 'ok'); return; }
      }
      btn.disabled = false; setM($('stBackupMsg'), '备份仍在进行，稍后点刷新查看');
    });
    /* CSV 导入 */
    async function pollCsv(btn) {
      for (var i = 0; i < 2400; i++) {
        await new Promise(function (res) { setTimeout(res, 800); });
        var st = null;
        try { st = await j('/api/minute/import/status'); } catch (e) {}
        if (!st || !st.ok) continue;
        if (st.running) { setM($('stCsvMsg'), '导入中 ' + (st.done || 0) + '/' + (st.total || 0) + ' · 写入 ' + (st.written || 0) + ' · 跳过 ' + (st.skipped || 0)); continue; }
        btn.disabled = false; btn.textContent = '导入 CSV';
        var s = st.summary;
        if (s) {
          var bits = [];
          if (s.files != null) bits.push(s.files + ' 个文件');
          bits.push(s.written + ' 个日文件');
          if (s.skipped) bits.push('跳过 ' + s.skipped);
          if (s.badRows) bits.push('坏行 ' + s.badRows);
          if (s.errors) bits.push('错误 ' + s.errors);
          setM($('stCsvMsg'), (s.errors ? '完成（有错误）' : '✔ 导入完成') + '：' + bits.join(' · '), s.errors ? 'err' : 'ok');
          loadStorage(true);
        } else setM($('stCsvMsg'), '导入结束');
        return;
      }
    }
    $('stCsvImportBtn').addEventListener('click', async function () {
      var p = ($('stCsvPath').value || '').trim();
      if (!p) { setM($('stCsvMsg'), '请填写 CSV 文件或目录路径', 'err'); $('stCsvPath').focus(); return; }
      var btn = $('stCsvImportBtn');
      btn.disabled = true; btn.textContent = '导入中…'; setM($('stCsvMsg'), '准备中…');
      var r = await postJson('/api/minute/import-csv', { path: p, force: !!$('stCsvForce').checked, volUnit: $('stCsvVolUnit').value || 'share', gran: 1 });
      if (!r || !r.ok) { btn.disabled = false; btn.textContent = '导入 CSV'; setM($('stCsvMsg'), '启动失败：' + ((r && r.error) || '未知错误'), 'err'); return; }
      try { localStorage.setItem('fuyao_csv_path', p); } catch (e) {}
      setM($('stCsvMsg'), '导入中…');
      pollCsv(btn);
    });
    try { var savedCsv = localStorage.getItem('fuyao_csv_path'); if (savedCsv && !$('stCsvPath').value) $('stCsvPath').value = savedCsv; } catch (e) {}
  }

  function setVersionLine() {
    var vv = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
    if ($('stVerMsg') && (!vv || /^当前\s*v?…?\s*$/.test($('stVerMsg').textContent.trim()))) $('stVerMsg').textContent = '当前 v' + (vv || '—');
  }

  function initPanel() {
    if (panelInited) return;
    var nav = $('stNav'); if (!nav) return;
    panelInited = true;
    nav.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.fn-set-nav-item') : null;
      if (b) showPane(b.getAttribute('data-pane'));
    });
    var search = $('stSearch');
    if (search) search.addEventListener('input', function () {
      var q = (search.value || '').trim().toLowerCase();
      var first = null;
      var items = nav.querySelectorAll('.fn-set-nav-item');
      Array.prototype.forEach.call(items, function (b) {
        var hit = !q || (b.textContent || '').toLowerCase().indexOf(q) >= 0 || (b.getAttribute('data-title') || '').toLowerCase().indexOf(q) >= 0;
        b.hidden = !hit;
        if (hit && !first) first = b;
      });
      var active = nav.querySelector('.fn-set-nav-item.active');
      if (q && first && (!active || active.hidden)) showPane(first.getAttribute('data-pane'));
    });
    if ($('stClose')) $('stClose').addEventListener('click', closeSt);
    mask.addEventListener('click', function (e) { if (e.target === mask) closeSt(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mask.classList.contains('open')) closeSt(); });
    var nh = $('stNoticeHistoryBtn');
    if (nh) nh.addEventListener('click', function () {
      closeSt();
      if (window.FuyaoNoticeCenter && window.FuyaoNoticeCenter.openList) window.FuyaoNoticeCenter.openList();
    });
    // 版本更新按钮（若 update-check.js 没接管则自行检查）
    var ck = $('stCheckUpdate');
    if (ck) ck.addEventListener('click', function () {
      if (ck.__fxHandled) return;
      if (window.FuyaoUpdate) return; // 页面已加载 update-check.js，由它统一处理
      var e = $('stVerMsg');
      var cur = (window.FuyaoVersion && window.FuyaoVersion.version) || window.APP_VERSION || '';
      if (e) e.textContent = '正在检查…（当前 v' + cur + '）';
      var sc = document.createElement('script');
      sc.src = VERSION_URL + (VERSION_URL.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
      sc.onload = function () {
        var v = window.FuyaoVersion;
        if (sc.parentNode) sc.parentNode.removeChild(sc);
        if (!v || !v.version) { if (e) e.textContent = '检查失败，请稍后重试'; return; }
        if (cmpVer(v.version, cur) > 0) {
          if (e) e.textContent = '发现新版本 v' + v.version + ' · 点击下载';
          ck.textContent = '前往下载';
          ck.onclick = function () { try { window.open(DOWNLOAD_URL, '_blank', 'noopener'); } catch (err) { location.href = DOWNLOAD_URL; } };
        } else if (e) e.textContent = '当前 v' + cur + ' · 已是最新';
      };
      sc.onerror = function () { if (sc.parentNode) sc.parentNode.removeChild(sc); if (e) e.textContent = '检查失败，请稍后重试'; };
      document.head.appendChild(sc);
    });
    // 懒初始化 ops 绑定（data 面板打开时直接可用）
    try { initOps(); } catch (e) {}
    ensureAppearance();
    setVersionLine();
  }
})();