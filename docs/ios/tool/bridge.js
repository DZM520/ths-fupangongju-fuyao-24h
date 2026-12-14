/* 24h 常驻服务桥接：把复盘工具页里的 API Key 单向同步给后台记录器（仅在 http://127.0.0.1 下有效） */
(function () {
  'use strict';
  var KEY_LC = 'fuyao_api_key';
  var endpoint = '/api/key';
  var lastSent = '';

  function sync(key) {
    if (!key || key === lastSent) return;
    lastSent = key;
    try {
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: key, source: 'tool-page' }),
      })
        .then(function (r) { return r.json(); })
        .then(function (r) {
          if (r && r.ok) {
            console.log('[24h 服务] Key 已同步，后台整点自动记录已启用');
          } else if (r && r.error) {
            console.log('[24h 服务] Key 同步失败：' + r.error);
          }
        })
        .catch(function () {
          /* 不是由本地 24h 服务托管时静默失败 */
        });
    } catch (e) {
      /* ignore */
    }
  }

  // 1) 页面已有 Key（自动登录）时立即同步
  try {
    var saved = localStorage.getItem(KEY_LC);
    if (saved) sync(saved);
  } catch (e) {}

  // 2) 登录 / 保存按钮点击后同步
  document.addEventListener(
    'click',
    function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest('#loginBtn, #saveKeyBtn')) return;
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        var input = document.getElementById('apiKeyInput');
        var v = input && input.value ? input.value.trim() : '';
        if (v) {
          clearInterval(timer);
          sync(v);
        } else if (tries > 20) {
          clearInterval(timer);
        }
      }, 200);
    },
    true
  );
})();
