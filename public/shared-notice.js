/* ============================================================
 * shared-notice.js — 全站唯一的「系统公告」远程推送实现（单源）
 *
 * 发布端清单：https://fuyao-hot-update.github.io/notice.js
 *   （源文件 docs\notice.js，改完跑 scripts\publish-notice.ps1 推送）
 * 清单格式（window.FuyaoNotices）：
 *   { updated: '2026-12-24 22:30', items: [ { id, title, date, body: [...], active? } ] }
 *   body 每行一段：# 开头 → 蓝色重点行；! 开头 → 灰色小字；其余 → 正文；
 *   行内支持 **加粗**、[文字](https://链接)，裸网址自动变蓝可点。
 *
 * 行为约定：
 *  - 所有业务页外链本脚本；PC 端常驻 SPA 只在最外层页面实例化（iframe 子页直接跳过），
 *    保证同一时刻只弹一份。
 *  - 页面可见时每 60 秒拉一次清单，切回前台立即补查；纯 <script> 加载（JSONP 风格），
 *    安卓 file:// 与 PC / 局域网 http 都能用，不受 CORS 限制。
 *  - 未读（按公告 id 记在 localStorage「fuyao_notice_ack_v1」）才弹窗；同 id 只弹一次，
 *    想重新提醒已读用户就换一个新 id。
 *  - 「更多公告」在弹窗内切换全部公告列表；「我知道了」标记当前公告已读并关闭，
 *    若还有其它未读公告会接着弹下一条。
 *  - 联调覆盖（正式用户不设）：localStorage.fuyao_notice_url / fuyao_notice_poll_ms
 * ============================================================ */
(function () {
  'use strict';
  if (window.FuyaoNoticeCenter) return;
  try { if (window.top !== window) return; } catch (e) { return; }

  var FEED_URL = 'https://fuyao-hot-update.github.io/notice.js';
  var ACK_KEY = 'fuyao_notice_ack_v1';
  var DEFAULT_POLL_MS = 60000;
  var FIRST_DELAY_MS = 1400;
  var LOAD_TIMEOUT_MS = 6000;
  var Z_INDEX = 100300;

  var items = [];          // 清单里的全部公告（active:false 保留用于历史回看，只不自动弹）
  var state = { open: false, view: 'detail', curId: '', historyMode: false };
  var memAck = {};         // localStorage 不可用时兜底（至少本次打开内不重复弹）
  var loading = false;
  var lastCheckAt = 0;
  var mask = null;
  var card = null;
  var btnMore = null;
  var btnOk = null;
  var cssDone = false;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function feedUrl() {
    var o = lsGet('fuyao_notice_url');
    return o && /^https?:\/\//i.test(o) ? o : FEED_URL;
  }
  function pollMs() {
    var p = parseInt(lsGet('fuyao_notice_poll_ms') || '', 10);
    return (p >= 1000 && p <= 3600000) ? p : DEFAULT_POLL_MS;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 行内轻标记：**加粗** / [文字](https://…) / 裸网址自动链接；其余全部按纯文本转义 */
  function inline(raw) {
    var src = String(raw == null ? '' : raw);
    var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+)/g;
    var out = '';
    var last = 0;
    var m;
    function fmt(t) {
      return esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong class="fn-notice-strong">$1</strong>');
    }
    function anchor(url, label) {
      var u = esc(url);
      return '<a class="fn-notice-link" href="' + u + '" data-href="' + u + '" rel="noopener noreferrer">' + label + '</a>';
    }
    while ((m = re.exec(src))) {
      out += fmt(src.slice(last, m.index));
      if (m[1] != null) {
        out += anchor(m[2], fmt(m[1]));
      } else {
        var url = m[3].replace(/[),.;:!?，。；：！？）】、]+$/, '');
        var trail = m[3].slice(url.length);
        out += anchor(url, esc(url)) + esc(trail);
      }
      last = m.index + m[0].length;
    }
    out += fmt(src.slice(last));
    return out;
  }

  function normalizeBody(body) {
    if (Array.isArray(body)) {
      return body.map(function (x) { return String(x == null ? '' : x); });
    }
    if (typeof body === 'string') return body.split(/\r?\n/);
    return [];
  }

  function normalizeFeed(feed) {
    if (!feed || typeof feed !== 'object' || !Array.isArray(feed.items)) return null;
    var out = [];
    var seen = {};
    feed.items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var id = String(it.id == null ? '' : it.id).trim();
      var title = String(it.title == null ? '' : it.title).trim();
      if (!id || !title || seen[id]) return;
      seen[id] = 1;
      out.push({
        id: id,
        title: title,
        date: String(it.date == null ? '' : it.date).trim(),
        body: normalizeBody(it.body),
        active: it.active !== false
      });
    });
    return out;
  }

  function readAck() {
    var o = null;
    try { o = JSON.parse(lsGet(ACK_KEY) || '{}'); } catch (e) { o = null; }
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  }
  function isAcked(id) {
    if (!id) return true;
    if (memAck[id]) return true;
    return !!readAck()[id];
  }
  function ack(id) {
    if (!id) return;
    memAck[id] = 1;
    var o = readAck();
    o[id] = Date.now();
    lsSet(ACK_KEY, JSON.stringify(o));
  }

  function formatDate(d) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(d || ''));
    if (!m) return String(d || '');
    return m[1] + '年' + parseInt(m[2], 10) + '月' + parseInt(m[3], 10) + '日';
  }

  function bodyHtml(item) {
    var html = '';
    item.body.forEach(function (lineRaw) {
      var line = String(lineRaw == null ? '' : lineRaw).replace(/\s+$/, '');
      if (!line.trim()) return;
      if (/^#\s+/.test(line)) {
        html += '<div class="fn-notice-h">' + inline(line.replace(/^#\s+/, '')) + '</div>';
      } else if (/^!\s+/.test(line)) {
        html += '<div class="fn-notice-note">' + inline(line.replace(/^!\s+/, '')) + '</div>';
      } else {
        html += '<div class="fn-notice-p">' + inline(line) + '</div>';
      }
    });
    return html;
  }

  function ensureCss() {
    if (cssDone || document.getElementById('fnNoticeCss')) { cssDone = true; return; }
    cssDone = true;
    var st = document.createElement('style');
    st.id = 'fnNoticeCss';
    st.textContent = [
      '#fnNoticeMask{position:fixed;inset:0;z-index:' + Z_INDEX + ';display:none;align-items:center;justify-content:center;padding:24px;background:rgba(3,7,14,.72);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);box-sizing:border-box;margin:0;overflow:hidden}',
      '#fnNoticeMask.open{display:flex}',
      '#fnNoticeMask,#fnNoticeMask *{box-sizing:border-box;text-shadow:none!important;-webkit-text-stroke:0!important;font-style:normal!important;letter-spacing:0}',
      '#fnNoticeMask .fn-notice-box{width:min(520px,100%);max-height:min(86vh,760px);max-height:min(86dvh,760px);display:flex;flex-direction:column;background:#1a1f27;color:#eef2f7;border:1px solid rgba(255,255,255,.12);border-radius:20px;box-shadow:0 28px 90px rgba(0,0,0,.72),0 0 0 1px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.05);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-size:14px;line-height:1.6;overflow:hidden;padding:0;margin:0;text-align:left}',
      '#fnNoticeMask .fn-notice-head{position:relative;flex:0 0 auto;height:58px;display:flex;align-items:center;justify-content:center;padding:0 58px}',
      '#fnNoticeMask .fn-notice-title{font-size:19px;font-weight:700;color:#f7f9fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#fnNoticeMask .fn-notice-x{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:32px;height:32px;min-width:0;min-height:0;padding:0!important;margin:0!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:50%!important;background:rgba(255,255,255,.055)!important;background-image:none!important;color:#a8b3c0!important;font-size:20px!important;font-weight:400!important;line-height:1!important;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:none!important}',
      '#fnNoticeMask .fn-notice-x:hover{background:rgba(255,255,255,.14)!important;color:#fff!important;filter:none!important}',
      '#fnNoticeMask .fn-notice-card{flex:1 1 auto;min-height:0;margin:0 18px 16px;padding:18px 18px 20px;background:#242a33;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.18) transparent}',
      '#fnNoticeMask .fn-notice-card::-webkit-scrollbar{width:6px}',
      '#fnNoticeMask .fn-notice-card::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:99px}',
      '#fnNoticeMask .fn-notice-headline{font-size:18px;font-weight:700;color:#fff;line-height:1.45;margin:0 0 5px;word-break:break-word}',
      '#fnNoticeMask .fn-notice-date{font-size:12.5px;color:#99a5b3;line-height:1.5;margin:0 0 12px}',
      '#fnNoticeMask .fn-notice-divider{height:1px;background:linear-gradient(90deg,rgba(255,255,255,.13),rgba(255,255,255,.04));margin:0 0 14px}',
      '#fnNoticeMask .fn-notice-h{font-size:15.5px;font-weight:700;color:#4ea1ff;line-height:1.55;margin:14px 0 5px;word-break:break-word}',
      '#fnNoticeMask .fn-notice-h:first-child{margin-top:0}',
      '#fnNoticeMask .fn-notice-p{font-size:14.5px;color:#e6ebf2;line-height:1.8;margin:0 0 3px;word-break:break-word}',
      '#fnNoticeMask .fn-notice-note{font-size:12.5px;color:#97a3b0;line-height:1.7;margin:8px 0 0;word-break:break-word}',
      '#fnNoticeMask .fn-notice-strong{font-weight:700;color:#fff}',
      '#fnNoticeMask .fn-notice-link{color:#4ea1ff!important;text-decoration:none!important;word-break:break-all;cursor:pointer;font-weight:inherit}',
      '#fnNoticeMask .fn-notice-link:hover{text-decoration:underline!important}',
      '#fnNoticeMask .fn-notice-list-item{display:block;width:100%;text-align:left;background:transparent!important;background-image:none!important;border:none!important;border-bottom:1px solid rgba(255,255,255,.09)!important;padding:13px 6px!important;margin:0!important;color:inherit!important;cursor:pointer;border-radius:0!important;box-shadow:none!important;font-family:inherit;font-size:14px!important;font-weight:400!important;line-height:1.5!important;min-width:0;min-height:0}',
      '#fnNoticeMask .fn-notice-list-item:last-child{border-bottom:none!important}',
      '#fnNoticeMask .fn-notice-list-item:hover{background:rgba(255,255,255,.05)!important;filter:none!important}',
      '#fnNoticeMask .fn-notice-li-t{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;color:#f0f3f7;line-height:1.45}',
      '#fnNoticeMask .fn-notice-li-d{font-size:12px;color:#99a5b3;margin-top:3px;line-height:1.5}',
      '#fnNoticeMask .fn-notice-unread{flex:0 0 auto;width:7px;height:7px;border-radius:50%;background:#ff5a4f;display:inline-block}',
      '#fnNoticeMask .fn-notice-archived{flex:0 0 auto;font-size:11px;font-weight:500;color:#8491a0;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:1px 7px;margin-left:auto;line-height:1.5}',
      '#fnNoticeMask .fn-notice-empty{font-size:13px;color:#99a5b3;padding:8px 0}',
      '#fnNoticeMask .fn-notice-foot{flex:0 0 auto;display:flex;gap:12px;padding:0 18px 18px}',
      '#fnNoticeMask .fn-notice-btn{flex:1 1 0;min-width:0;height:48px;padding:0 12px!important;margin:0!important;border-radius:12px!important;font-family:inherit;font-size:15.5px!important;font-weight:600!important;line-height:1!important;cursor:pointer;box-shadow:none!important;background-image:none!important;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap}',
      '#fnNoticeMask .fn-notice-more{background:transparent!important;color:#3f9bff!important;border:1px solid #2f7fe0!important}',
      '#fnNoticeMask .fn-notice-more:hover{background:rgba(47,127,224,.14)!important;filter:none!important}',
      '#fnNoticeMask .fn-notice-ok{background:#1a8cff!important;color:#fff!important;border:1px solid #1a8cff!important}',
      '#fnNoticeMask .fn-notice-ok:hover{background:#0f7de8!important;filter:none!important}',
      '@media(max-width:480px){#fnNoticeMask{padding:14px;background:rgba(3,7,14,.68)}#fnNoticeMask .fn-notice-box{width:100%;max-height:88vh;max-height:88dvh;border-radius:18px}#fnNoticeMask .fn-notice-head{height:50px;padding:0 50px}#fnNoticeMask .fn-notice-title{font-size:17.5px}#fnNoticeMask .fn-notice-x{right:10px;width:30px;height:30px;font-size:19px!important}#fnNoticeMask .fn-notice-card{margin:0 12px 12px;padding:15px 14px 17px;border-radius:12px}#fnNoticeMask .fn-notice-foot{padding:0 12px 12px;gap:10px}#fnNoticeMask .fn-notice-btn{height:46px;font-size:14.5px!important}#fnNoticeMask .fn-notice-headline{font-size:16.5px}#fnNoticeMask .fn-notice-p{font-size:14px;line-height:1.75}}'
    ].join('');
    document.head.appendChild(st);
  }

  function ensureDom() {
    if (mask && mask.parentNode) return;
    ensureCss();
    mask = document.createElement('div');
    mask.id = 'fnNoticeMask';
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.setAttribute('aria-label', '系统公告');
    mask.innerHTML = [
      '<div class="fn-notice-box">',
      '  <div class="fn-notice-head">',
      '    <span class="fn-notice-title">系统公告</span>',
      '    <button type="button" class="fn-notice-x" aria-label="关闭">×</button>',
      '  </div>',
      '  <div class="fn-notice-card" id="fnNoticeCard"></div>',
      '  <div class="fn-notice-foot">',
      '    <button type="button" class="fn-notice-btn fn-notice-more" id="fnNoticeMore">更多公告</button>',
      '    <button type="button" class="fn-notice-btn fn-notice-ok" id="fnNoticeOk">我知道了</button>',
      '  </div>',
      '</div>'
    ].join('');
    (document.body || document.documentElement).appendChild(mask);
    card = mask.querySelector('#fnNoticeCard');
    btnMore = mask.querySelector('#fnNoticeMore');
    btnOk = mask.querySelector('#fnNoticeOk');

    mask.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var a = t.closest('a.fn-notice-link');
      if (a) {
        e.preventDefault();
        var u = a.getAttribute('data-href') || a.getAttribute('href') || '';
        if (/^https?:\/\//i.test(u)) openExternal(u);
        return;
      }
      if (t.closest('.fn-notice-x')) { ackAndClose(); return; }
      if (t.closest('#fnNoticeOk')) { ackAndClose(); return; }
      if (t.closest('#fnNoticeMore')) { toggleList(); return; }
      var li = t.closest('.fn-notice-list-item');
      if (li) {
        var id = li.getAttribute('data-id') || '';
        if (id) { state.curId = id; state.view = 'detail'; render(); }
      }
    });
    document.addEventListener('keydown', function (e) {
      if (!state.open) return;
      if (e.key === 'Escape' || e.keyCode === 27) {
        e.preventDefault();
        e.stopPropagation();
        ackAndClose();
      }
    }, true);
  }

  function findItem(id) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }

  function render() {
    if (!card) return;
    if (state.view === 'list') {
      var h = '';
      items.forEach(function (it) {
        var active = it.active !== false;
        var unread = active && !isAcked(it.id);
        h += '<button type="button" class="fn-notice-list-item" data-id="' + esc(it.id) + '">' +
          '<span class="fn-notice-li-t">' + (unread ? '<span class="fn-notice-unread" aria-label="未读"></span>' : '') + esc(it.title) +
          (!active ? '<span class="fn-notice-archived">已归档</span>' : '') + '</span>' +
          (it.date ? '<span class="fn-notice-li-d">' + esc(formatDate(it.date)) + '</span>' : '') +
          '</button>';
      });
      if (!h) h = '<div class="fn-notice-empty">' + (loading ? '公告加载中…' : '暂无公告') + '</div>';
      card.innerHTML = h;
      if (btnMore) { btnMore.style.display = items.length ? '' : 'none'; btnMore.textContent = '返回'; }
      if (btnOk) btnOk.textContent = state.historyMode ? '关闭' : '我知道了';
      return;
    }
    var cur = findItem(state.curId) || items[0];
    if (!cur) {
      card.innerHTML = '<div class="fn-notice-empty">' + (loading ? '公告加载中…' : '暂无公告') + '</div>';
      if (btnMore) btnMore.style.display = 'none';
      if (btnOk) btnOk.textContent = state.historyMode ? '关闭' : '我知道了';
      return;
    }
    var html = '<div class="fn-notice-headline">' + esc(cur.title) + '</div>';
    if (cur.date) html += '<div class="fn-notice-date">发布时间：' + esc(formatDate(cur.date)) + '</div>';
    html += '<div class="fn-notice-divider"></div>';
    html += bodyHtml(cur);
    card.innerHTML = html;
    card.scrollTop = 0;
    if (btnMore) { btnMore.style.display = ''; btnMore.textContent = state.historyMode ? '公告列表' : '更多公告'; }
    if (btnOk) btnOk.textContent = state.historyMode ? '关闭' : '我知道了';
  }

  function show(id, view, historyMode) {
    ensureDom();
    var target = findItem(id) || items[0];
    if (!target) return;
    state.open = true;
    state.historyMode = !!historyMode;
    state.curId = target.id;
    state.view = view === 'list' ? 'list' : 'detail';
    render();
    mask.classList.add('open');
  }

  // 设置 → 关于与更新 → 历史公告：打开全部公告列表（含已归档），不自动标记已读
  function openList() {
    ensureDom();
    state.open = true;
    state.historyMode = true;
    state.view = 'list';
    var cur = findItem(state.curId) || items[0];
    if (cur) state.curId = cur.id;
    render();
    mask.classList.add('open');
    if (!items.length) loadFeed();
  }

  function close() {
    state.open = false;
    if (mask) mask.classList.remove('open');
  }

  function showNextUnread() {
    if (state.open) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].active !== false && !isAcked(items[i].id)) { show(items[i].id, 'detail', false); return; }
    }
  }

  function ackAndClose() {
    // 从设置里打开的历史公告只是回看：关闭不写已读、也不再接着弹
    if (state.historyMode) { close(); return; }
    var id = state.curId;
    close();
    if (id) ack(id);
    setTimeout(showNextUnread, 160);
  }

  function toggleList() {
    if (!state.open) return;
    state.view = state.view === 'list' ? 'detail' : 'list';
    render();
  }

  function openExternal(url) {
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
    try { location.href = url; } catch (e3) {}
  }

  function applyFeed(feed) {
    var next = normalizeFeed(feed);
    if (!next) return;
    items = next;
    if (state.open) {
      if (!items.length) {
        if (state.view === 'list' || state.historyMode) render();
        else close();
        return;
      }
      if (state.view === 'list') {
        if (!findItem(state.curId)) state.curId = items[0].id;
        render();
        return;
      }
      if (!findItem(state.curId)) {
        close();
        showNextUnread();
        return;
      }
      render();
      return;
    }
    showNextUnread();
  }

  /* 用 <script> 拉远程清单：安卓 file:// 不受 CORS 限制；读完把全局还原，清单只当数据用 */
  function loadFeed() {
    if (loading) return;
    loading = true;
    lastCheckAt = Date.now();
    var done = false;
    var backup = window.FuyaoNotices;
    var sc = document.createElement('script');
    var timer = setTimeout(function () {
      finish(null);
    }, LOAD_TIMEOUT_MS);
    function finish(v) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (sc.parentNode) sc.parentNode.removeChild(sc);
      try { window.FuyaoNotices = backup; } catch (e) {}
      loading = false;
      if (v) applyFeed(v);
      else if (state.open && state.view === 'list' && !items.length) render();
    }
    sc.onload = function () {
      var v = null;
      try { v = window.FuyaoNotices; } catch (e) {}
      finish(v && typeof v === 'object' ? v : null);
    };
    sc.onerror = function () { finish(null); };
    var url = feedUrl();
    sc.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    (document.head || document.documentElement).appendChild(sc);
  }

  function check() {
    if (document.visibilityState === 'hidden') return;
    loadFeed();
  }

  function boot() {
    ensureCss();
    loadFeed();
    setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      loadFeed();
    }, pollMs());
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheckAt < 3000) return;
      loadFeed();
    });
    window.addEventListener('focus', function () {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheckAt < 5000) return;
      loadFeed();
    });
  }

  window.FuyaoNoticeCenter = {
    check: function () { loadFeed(); },
    open: function (id) {
      if (!items.length) return;
      if (id) show(id, 'detail', false);
      else {
        var first = null;
        for (var i = 0; i < items.length; i++) {
          if (items[i].active !== false && !isAcked(items[i].id)) { first = items[i]; break; }
        }
        if (!first) for (var j = 0; j < items.length; j++) { if (items[j].active !== false) { first = items[j]; break; } }
        show(first ? first.id : items[0].id, 'detail', false);
      }
    },
    list: function () { if (items.length) show((findItem(state.curId) || items[0]).id, 'list', false); },
    openList: function () { openList(); },
    ackAll: function () { items.forEach(function (it) { ack(it.id); }); },
    get items() { return items.slice(); },
    get state() { return { open: state.open, view: state.view, curId: state.curId, historyMode: state.historyMode }; }
  };

  setTimeout(boot, FIRST_DELAY_MS);
})();