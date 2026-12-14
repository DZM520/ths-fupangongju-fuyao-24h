/* ============================================================
 * update-check.js — 全站唯一的「检查更新」实现
 * 替换此前散落在各页的重复内联版本（那些内联块只在 dashboard 生效，
 * 设置面板里的按钮一直没绑事件，点了没反应）。
 *
 * 特性：
 *  - 当前版本从随程序部署的 version.js 读取，不再硬编码（改版本只改 version.js）
 *  - 同时询问多个清单：本机/电脑服务、GitHub Pages、公网 v2、GitHub Release API
 *  - 取所有来源里的最高版本，避免某个清单没同步就误报「已是最新」
 *  - 事件委托绑定，设置面板里的按钮、页面上的按钮都能用
 *  - 任何失败都有明确文案，绝不静默无反应
 * ============================================================ */
(function () {
  'use strict';
  if (window.FuyaoUpdate) return;

  var REPO = 'DZM520/ths-fupangongju-fuyao-24h';
  var PAGES_VERSION = 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/version.js';
  var V2_VERSION = window.__FUYAO_VERSION_URL__ ||
    'https://fuyao-hot-download-v2.app.workbuddy.host/version.js?sharecode=POGJGT7FPB';
  var V2_DOWNLOAD = 'https://fuyao-hot-download-v2.app.workbuddy.host/?sharecode=POGJGT7FPB';
  var API_LATEST = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  var IS_FILE = location.protocol === 'file:';
  var IN_TOOL = location.pathname.indexOf('/tool/') >= 0;
  var SEEN_KEY = 'fuyao_seen_version';
  var SELF_URL = IS_FILE ? (IN_TOOL ? '../version.js' : 'version.js') : '/version.js';

  function pcBase() {
    try {
      if (window.Native && typeof window.Native.pref === 'function') {
        var b = String(window.Native.pref('pcBase') || '').trim();
        if (b && !/^https?:\/\//i.test(b)) b = 'http://' + b;
        return b.replace(/\/+$/, '');
      }
    } catch (e) {}
    return '';
  }

  function cmp(a, b) {
    var pa = String(a || '').replace(/^v/i, '').split(/[.\-+]/);
    var pb = String(b || '').replace(/^v/i, '').split(/[.\-+]/);
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = parseInt(pa[i], 10); var y = parseInt(pb[i], 10);
      x = isNaN(x) ? 0 : x; y = isNaN(y) ? 0 : y;
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }

  // 用 <script> 拉清单：安卓 file:// 下最稳，也不受 CORS 影响
  // 注意：远程 version.js 内部执行的是 window.FuyaoVersion = {...}，会覆盖本地真源。
  // 这里先备份、读完立刻还原，否则检查一次更新，页面上的「当前版本」就变成线上那份了。
  function loadManifest(url, timeout) {
    return new Promise(function (resolve) {
      var done = false;
      var backup = window.FuyaoVersion;
      var sc = document.createElement('script');
      var timer = setTimeout(function () {
        if (done) return; done = true;
        cleanup(); resolve(null);
      }, timeout || 5000);
      function cleanup() {
        clearTimeout(timer);
        if (sc.parentNode) sc.parentNode.removeChild(sc);
      }
      sc.onload = function () {
        if (done) return; done = true; cleanup();
        var v = window.FuyaoVersion;
        window.FuyaoVersion = backup;   // 还原本地真源，远程清单只当数据用
        resolve(v && v.version ? v : null);
      };
      sc.onerror = function () {
        if (done) return; done = true; cleanup();
        window.FuyaoVersion = backup;
        resolve(null);
      };
      sc.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
      document.head.appendChild(sc);
    });
  }

  // GitHub Release API：清单文件可能忘了更新，这里拿真实最新 tag
  function loadRelease(timeout) {
    if (!window.fetch) return Promise.resolve(null);
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 5000);
    var opt = { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' };
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(API_LATEST, opt).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (j) {
      clearTimeout(timer);
      if (!j || !j.tag_name) return null;
      var apk = '';
      (j.assets || []).forEach(function (a) {
        if (a && /\.apk$/i.test(a.name) && !apk) apk = a.browser_download_url;
      });
      return {
        version: String(j.tag_name).replace(/^v/i, ''),
        apk: apk,
        url: 'https://github.com/' + REPO + '/releases/latest',
        notes: j.name || '',
        from: 'release'
      };
    }).catch(function () { clearTimeout(timer); return null; });
  }

  function getSelf() {
    return loadManifest(SELF_URL, 4000).then(function (v) {
      return v && v.version ? String(v.version) : '';
    });
  }

  function readSeen() {
    try { return localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; }
  }
  function writeSeen(v) {
    try { localStorage.setItem(SEEN_KEY, v); } catch (e) {}
  }
  function dismissed(v) {
    try { return sessionStorage.getItem('fuyao_update_dismissed') === v; } catch (e) { return false; }
  }

  function toast(text, kind) {
    var t = window.toast;
    if (typeof t === 'function') { try { t(text, kind || 'info'); return; } catch (e) {} }
    var el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100100;' +
      'background:rgba(18,24,38,.94);color:#eaf1ff;border:1px solid rgba(255,255,255,.14);' +
      'padding:9px 16px;border-radius:10px;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,.45)';
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }

  function msgNodes() {
    var out = [];
    ['stVerMsg', 'updateMsg'].forEach(function (id) {
      var e = document.getElementById(id);
      if (e) out.push(e);
    });
    document.querySelectorAll('[data-fuyao-ver]').forEach(function (e) { out.push(e); });
    return out;
  }
  function setMsg(text, highlight) {
    msgNodes().forEach(function (e) {
      e.textContent = text;
      if (highlight) e.style.color = '#ff9a5e';
      else e.style.color = '';
    });
  }
  function buttons() {
    return document.querySelectorAll('#stCheckUpdate, #checkUpdateBtn, [data-fuyao-check]');
  }
  function setBtn(text) {
    buttons().forEach(function (b) { b.textContent = text; b.removeAttribute('data-target'); });
  }

  function openExternal(url) {
    if (!url) return;
    try {
      if (window.Native && typeof window.Native.openUrl === 'function') {
        window.Native.openUrl(url);
        return;
      }
    } catch (e) {}
    try {
      var w = window.open(url, '_blank', 'noopener');
      if (w) return;
    } catch (e2) {}
    location.href = url;
  }

  function banner(info, self) {
    if (document.getElementById('fuyaoUpdateBanner')) return;
    if (!document.getElementById('fuyaoUpdateStyle')) {
      var st = document.createElement('style');
      st.id = 'fuyaoUpdateStyle';
      st.textContent =
        '.fuyao-update-banner{position:fixed;top:0;left:0;right:0;z-index:100050;display:flex;' +
        'align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;font-size:12px;color:#fff;' +
        'background:linear-gradient(90deg,#0d47a1,#1565c0);box-shadow:0 4px 16px rgba(0,0,0,.45)}' +
        '.fuyao-update-banner .u-note{opacity:.82;font-size:11px;flex:1;min-width:110px;overflow:hidden;' +
        'text-overflow:ellipsis;white-space:nowrap}' +
        '.fuyao-update-banner button{border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);' +
        'color:#fff;border-radius:7px;padding:4px 9px;font-size:11.5px;cursor:pointer;white-space:nowrap}' +
        '.fuyao-update-banner button.u-go{background:#fff;color:#0d47a1;border-color:#fff;font-weight:600}';
      document.head.appendChild(st);
    }
    var bar = document.createElement('div');
    bar.id = 'fuyaoUpdateBanner';
    bar.className = 'fuyao-update-banner';
    bar.innerHTML = '<span>🆕 新版本 v' + info.version + ' 已发布</span>' +
      '<span class="u-note">' + (info.notes || '') + '</span>' +
      '<button type="button" class="u-go" data-act="go">前往下载</button>' +
      '<button type="button" data-act="later">稍后</button>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!b) return;
      if (b.getAttribute('data-act') === 'go') {
        writeSeen(info.version);
        openExternal(info._download);
      } else {
        try { sessionStorage.setItem('fuyao_update_dismissed', info.version); } catch (e2) {}
      }
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });
    document.body.appendChild(bar);
  }

  var state = { self: '', latest: null, busy: false };
  var listeners = [];
  function emit() {
    listeners.forEach(function (f) { try { f(state); } catch (e) {} });
  }

  // 收集所有来源，返回最高版本
  function collect(self) {
    var b = pcBase();
    var jobs = [];
    if (b) jobs.push(loadManifest(b + '/version.js', 4000).then(function (v) {
      if (v) { v.from = 'pc'; v._download = b + '/download.html'; v._apk = b + (v.apk && v.apk.charAt(0) === '/' ? v.apk : '/' + (v.apk || 'FuyaoHotLocal.apk')); }
      return v;
    }));
    jobs.push(loadManifest(PAGES_VERSION, 5000).then(function (v) { if (v) v.from = 'pages'; return v; }));
    jobs.push(loadManifest(V2_VERSION, 5000).then(function (v) { if (v) v.from = 'v2'; return v; }));
    jobs.push(loadRelease(5000));
    if (IS_FILE) jobs.push(loadManifest(SELF_URL, 1500)); // 至少让「当前版本」可用

    return Promise.all(jobs).then(function (list) {
      var best = null;
      list.forEach(function (v) {
        if (!v || !v.version) return;
        if (!best || cmp(v.version, best.version) > 0) best = v;
      });
      if (!best) return null;
      if (!best._download) {
        best._download = best.url || (IS_FILE && pcBase() ? pcBase() + '/download.html' : V2_DOWNLOAD);
      }
      if (!best._apk) {
        best._apk = best.apk ? (/^https?:\/\//i.test(best.apk) ? best.apk : (pcBase() || '') + '/' + best.apk.replace(/^\//, '')) :
          'https://github.com/' + REPO + '/releases/latest/download/FuyaoHotLocal.apk';
      }
      return best;
    });
  }

  function check(manual) {
    if (!state.self) setMsg('正在检查…', false);
    buttons().forEach(function (b) { b.disabled = true; });
    return getSelf().then(function (self) {
      state.self = self || state.self;
      if (state.self) window.APP_VERSION = state.self;
      if (!state.self) {
        state.busy = false;
        buttons().forEach(function (b) { b.disabled = false; });
        setBtn('检查更新');
        setMsg('检查失败：读不到本地版本', true);
        if (manual) toast('检查失败，请刷新页面重试', 'warn');
        emit();
        return state;
      }
      setMsg('正在检查…', false);
      return collect(state.self).then(function (best) {
        state.busy = false;
        state.latest = best;
        buttons().forEach(function (b) { b.disabled = false; });
        if (!best) {
          setBtn('检查更新');
          setMsg('当前 v' + state.self + ' · 检查失败，网络不通', true);
          if (manual) toast('检查不到版本信息，请检查网络', 'warn');
          emit();
          return state;
        }
        var newer = cmp(best.version, state.self) > 0;
        if (!newer) {
          setBtn('检查更新');
          setMsg('当前 v' + state.self + ' · 已是最新', false);
          if (manual) toast('已是最新版本 v' + state.self, 'ok');
          emit();
          return state;
        }
        setMsg('当前 v' + state.self + ' · 发现新版本 v' + best.version, true);
        buttons().forEach(function (b) {
          b.textContent = '前往下载';
          b.setAttribute('data-target', best._download);
        });
        if (manual) {
          toast('发现新版本 v' + best.version + '，正在打开下载页', 'ok');
          writeSeen(best.version);
          openExternal(best._download);
        } else if (readSeen() !== best.version && !dismissed(best.version)) {
          banner(best, state.self);
        }
        emit();
        return state;
      });
    }).catch(function (e) {
      state.busy = false;
      buttons().forEach(function (b) { b.disabled = false; });
      setBtn('检查更新');
      setMsg('当前 v' + (state.self || '?') + ' · 检查失败，请重试', true);
      if (manual) toast('检查失败：' + (e && e.message ? e.message : '未知错误'), 'warn');
      emit();
      return state;
    });
  }

  // 事件委托：不管面板何时重建、按钮在哪页，都能点
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('#stCheckUpdate, #checkUpdateBtn, [data-fuyao-check]') : null;
    if (!b) return;
    // 阻断其他旧的/重复的检查逻辑，保证只有这一份在跑
    e.preventDefault();
    e.stopPropagation();
    var target = b.getAttribute('data-target');
    if (target) { openExternal(target); return; }
    if (state.busy) return;
    state.busy = true;
    check(true);
  }, true);

  function initText() {
    if (!msgNodes().length) return;
    getSelf().then(function (self) {
      state.self = self || state.self;
      if (state.self) { window.APP_VERSION = state.self; setMsg('当前 v' + state.self, false); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initText);
  else initText();
  setTimeout(function () { if (!state.busy) check(false); }, 2000);

  window.FuyaoUpdate = {
    check: check,
    get state() { return state; },
    onChange: function (f) { if (typeof f === 'function') listeners.push(f); }
  };
})();