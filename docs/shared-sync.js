/* ============================================================
 * shared-sync.js — 复盘 24h 全站个人数据云同步（GitHub Gist）
 * 同步范围：所有 fuyao_ 开头的 localStorage 键（复盘预案/主题/导航排序等）
 * 后端：私有 Gist（token 仅 gist 权限）；配置预置，开箱即用。
 * 策略：本地数据变化 → 防抖上传；定时拉取云端更新 → 合并回本地。
 * ============================================================ */
(function (global) {
  'use strict';

  var CFG_KEY = 'fuyao_sync_config';
  var META_KEY = 'fuyao_sync_meta';
  var FILE = 'fuyao-sync.json';
  var API = 'https://api.github.com/gists/';
  var EXCLUDE = /^fuyao_sync_/;
  /* 本机偏好键：只在本地还没有时才接受云端值。
     排序/区间/筛选这类是「这台设备怎么显示」，云端旧值一旦覆盖就会出现
     「刚拖好导航顺序，重进又变回去」的问题。 */
  var LOCAL_PREF = /^fuyao_(nav_order|dash_sort|kline_range|kline_ma|trend_pref|freq_pref|freq_rankn|heat_pref|trend_src|overall_weight)$/;
  // 预置同步配置（用户私人 token，仅 gist 权限；可在设置里关闭）
  var DEFAULT = {
    token: '',
    gist: '59a764942b6f23f9e5a38b27ee15deca',
    on: true
  };

  function getCfg() {
    try {
      var o = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (o && typeof o === 'object') return o;
    } catch (e) {}
    return DEFAULT;
  }
  function setCfg(o) { try { localStorage.setItem(CFG_KEY, JSON.stringify(o)); } catch (e) {} }
  function getMeta() { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {} }

  function collect() {
    var d = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('fuyao_') === 0 && !EXCLUDE.test(k)) d[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return d;
  }
  function hash(s) {
    s = String(s); var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function snapHash(d) { return hash(JSON.stringify(d)); }

  function apply(remote) {
    if (!remote || typeof remote !== 'object') return false;
    var changed = false;
    Object.keys(remote).forEach(function (k) {
      if (k.indexOf('fuyao_') !== 0 || EXCLUDE.test(k)) return;
      /* 本机偏好：本地已有值就不被云端覆盖（新设备本地为空时才继承一次） */
      if (LOCAL_PREF.test(k)) {
        try { if (localStorage.getItem(k) != null) return; } catch (_) {}
      }
      if (k === 'fuyao_dash_theme') {
        var lm = 0, rm = 0;
        try { lm = Number((JSON.parse(localStorage.getItem(k) || '{}') || {})._mt) || 0; } catch (_) {}
        try { rm = Number((JSON.parse(String(remote[k]) || '{}') || {})._mt) || 0; } catch (_) {}
        if (lm > rm) return;
        /* 壁纸粘性：本地壁纸不被云端非壁纸覆盖 */
        try {
          var _lo = JSON.parse(localStorage.getItem(k) || '{}') || {};
          var _ro = JSON.parse(String(remote[k]) || '{}') || {};
          if (_lo.bgType === 'image' && _lo.imageDataUrl && _ro.bgType !== 'image') return;
        } catch (_) {}
      }
      try {
        if (localStorage.getItem(k) !== String(remote[k])) {
          localStorage.setItem(k, String(remote[k])); changed = true;
        }
      } catch (e) {}
    });
    if (changed) {
      try {
        window.dispatchEvent(new CustomEvent('fuyao-sync-applied', { detail: { keys: Object.keys(remote) } }));
        // 通知主题脚本刷新当前页（storage 事件默认不触发本页）
        try {
          window.dispatchEvent(new StorageEvent('storage', {
            key: 'fuyao_dash_theme', newValue: localStorage.getItem('fuyao_dash_theme'), storageArea: localStorage
          }));
        } catch (e2) {}
      } catch (e1) {}
    }
    return changed;
  }

  function headers(cfg) {
    return {
      'Authorization': 'Bearer ' + cfg.token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
  }

  var pulling = false, pushing = false;
  function pull(cb) {
    var cfg = getCfg();
    if (!cfg.on || !cfg.token || !cfg.gist) { cb && cb(false, '未启用'); return; }
    if (pulling) { cb && cb(false, '忙'); return; }
    pulling = true;
    fetch(API + cfg.gist, { method: 'GET', headers: headers(cfg), cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (g) {
        var f = g.files && g.files[FILE];
        if (!f || !f.content) throw new Error('云端无数据文件');
        var obj = JSON.parse(f.content);
        var meta = getMeta();
        var remoteAt = Number(obj.updatedAt) || 0;
        var remoteHash = snapHash(obj.data || {});
        var localHash = snapHash(collect());
        var msg;
        // 始终以内容为准：本地删了数据 / 云端时间戳没变，也要恢复。
        // 仅当内容一致时才跳过，避免无谓地修改 localStorage 造成循环。
        if (remoteHash !== localHash) {
          var changed = apply(obj.data || {});
          meta.lastApplied = remoteAt;
          meta.lastHash = snapHash(collect());
          setMeta(meta);
          msg = changed ? '已拉取云端更新' : '云端同步';
        } else {
          meta.lastApplied = Math.max(Number(meta.lastApplied)||0, remoteAt);
          setMeta(meta);
          msg = '已是最新';
        }
        setStatus(msg);
        pulling = false; cb && cb(true, msg);
      })
      .catch(function (e) {
        pulling = false; setStatus('拉取失败：' + (e.message || e), true);
        cb && cb(false, String(e.message || e));
      });
  }

  function push(cb) {
    var cfg = getCfg();
    if (!cfg.on || !cfg.token || !cfg.gist) { cb && cb(false, '未启用'); return; }
    if (pushing) { cb && cb(false, '忙'); return; }
    pushing = true;
    // 合并策略：云端数据作为超集，先并入本地，避免本地误删同步到云端导致其它设备丢数据。
    var d = collect();
    fetch(API + cfg.gist, { method: 'GET', headers: headers(cfg), cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (g) {
        var f = g.files && g.files[FILE];
        if (!f || !f.content) return null;
        try { return JSON.parse(f.content).data || {}; } catch (e) { return null; }
      })
      .then(function (remoteData) {
        if (remoteData) {
          Object.keys(remoteData).forEach(function (k) {
            if (k.indexOf('fuyao_') === 0 && !EXCLUDE.test(k) && d[k] == null) d[k] = remoteData[k];
          });
        }
        doPush(d, cb);
      })
      .catch(function () { doPush(d, cb); });
  }

  function doPush(d, cb) {
    var cfg = getCfg();
    var meta = getMeta();
    var obj = { app: 'fuyao247', updatedAt: Date.now(), device: meta.deviceId || '', data: d };
    var files = {}; files[FILE] = { content: JSON.stringify(obj) };
    fetch(API + cfg.gist, {
      method: 'PATCH', headers: headers(cfg),
      body: JSON.stringify({ description: 'fuyao247 云同步 · ' + new Date().toLocaleString('zh-CN'), files: files })
    })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function () {
        var m = getMeta();
        m.lastApplied = obj.updatedAt;
        m.lastHash = snapHash(collect());
        m.lastPush = Date.now();
        setMeta(m);
        setStatus('已上传');
        pushing = false; cb && cb(true, '已上传');
      })
      .catch(function (e) {
        pushing = false; setStatus('上传失败：' + (e.message || e), true);
        cb && cb(false, String(e.message || e));
      });
  }

  var pushTimer = null;
  function schedulePush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { pushTimer = null; push(); }, 2500);
  }

  function setStatus(text, err) {
    var el = document.getElementById('syncMsg');
    if (!el) return;
    el.textContent = text;
    el.style.color = err ? '#ff8a80' : '';
    var m = getMeta();
    var info = document.getElementById('syncInfo');
    if (info) info.textContent = m.lastPush ? ('上次上传 ' + new Date(m.lastPush).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })) : '';
  }

  // 轮询本地变化 → 上传；定时拉取云端 → 合并
  function startLoop() {
    var cfg = getCfg();
    var meta = getMeta();
    if (!meta.deviceId) { meta.deviceId = 'dev-' + Math.random().toString(36).slice(2, 8); setMeta(meta); }
    meta.lastHash = snapHash(collect()); setMeta(meta);
    // 启动：先让首屏渲染完，再在空闲时拉云端；不要和页面首屏抢网络/主线程
    var kickoff = function () { pull(function () { schedulePush(); }); };
    if ('requestIdleCallback' in window) requestIdleCallback(kickoff, { timeout: 6000 });
    else setTimeout(kickoff, 3000);
    setInterval(function () {
      var c = getCfg(); if (!c.on) return;
      if (document.visibilityState === 'hidden') return;
      var m = getMeta();
      if (snapHash(collect()) !== m.lastHash) schedulePush();
    }, 6000);
    setInterval(function () {
      var c = getCfg(); if (!c.on) return;
      if (document.visibilityState === 'hidden') return;
      if (!pushing) pull();
    }, 60000);
    // 其它页面 pull 写入 localStorage 时，本页更新基准 hash，避免误判为本地编辑而回传
    window.addEventListener('storage', function (e) {
      if (e.key && e.key.indexOf('fuyao_') === 0) {
        var m = getMeta(); m.lastHash = snapHash(collect()); setMeta(m);
      }
    });
  }

  // 设置面板里挂载「云同步」区
  function mountUI() {
    var tries = 0;
    var t = setInterval(function () {
      var panel = document.getElementById('stPanel');
      tries++;
      if (panel && !document.getElementById('syncSec')) {
        clearInterval(t);
        var sec = document.createElement('div');
        sec.className = 'st-sec'; sec.id = 'syncSec';
        sec.innerHTML =
          '<div class="st-label">云同步（本机预案 / 主题 / 排序）</div>' +
          '<div class="st-row">' +
          '  <button class="st-btn" id="syncNow">立即同步</button>' +
          '  <button class="st-btn" id="syncToggle"></button>' +
          '  <span class="st-label" id="syncMsg" style="margin-left:auto">待同步</span>' +
          '</div>' +
          '<div class="st-row" style="margin-top:5px"><span class="st-label" id="syncInfo" style="font-size:10px"></span></div>';
        var ver = document.getElementById('stCheckUpdate');
        var verSec = ver && ver.parentNode && ver.parentNode.parentNode ? ver.parentNode.parentNode : null;
        if (verSec && verSec.parentNode === panel) panel.insertBefore(sec, verSec);
        else panel.appendChild(sec);
        function refreshToggle() {
          var c = getCfg(); var b = document.getElementById('syncToggle');
          if (b) b.textContent = c.on ? '暂停同步' : '恢复同步';
          if (!c.on) setStatus('已暂停');
        }
        refreshToggle();
        document.getElementById('syncNow').onclick = function () {
          setStatus('同步中…');
          push(function (ok) { pull(); });
        };
        document.getElementById('syncToggle').onclick = function () {
          var c = getCfg(); c.on = !c.on; setCfg(c); refreshToggle();
          setStatus(c.on ? '已恢复，正在同步' : '已暂停');
          if (c.on) { pull(function () { schedulePush(); }); }
        };
      }
      if (tries > 100) clearInterval(t);
    }, 200);
  }

  global.FuyaoSync = { pull: pull, push: push, config: getCfg, setConfig: setCfg, collect: collect };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { startLoop(); mountUI(); });
  else { startLoop(); mountUI(); }
})(window);
