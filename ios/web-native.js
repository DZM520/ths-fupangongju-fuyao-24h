/* iOS / 网页版「本地服务端」：把页面里的 /api/* 接到 IndexedDB + 直连扶摇 API
   与安卓版的 native.js 行为一致，区别是：
   - 存储用 IndexedDB（iOS 上更稳，容量远大于 localStorage）
   - 没有后台定时（iOS 不允许网页后台跑），改为「打开/切回前台时自动补抓当前整点」
   - 导出用 Blob 下载（iOS 会走分享/存储面板） */
(function () {
  'use strict';

  var BASE = 'https://fuyao.aicubes.cn';
  var API_HOT = '/api/a-share/special-data/hot-stock-list';
  var API_SNAP = '/api/a-share/prices/snapshot';
  var API_HIST = '/api/a-share/prices/historical';
  var HOT_HEADER = ['排名', '股票代码', '股票名称', '现价', '当时涨幅(%)', '热度', '交易所', '抓取时间'];
  var VERSION = '9.9.13.0';

  var origFetch = window.fetch ? window.fetch.bind(window) : null;

  function resp(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowText() {
    var d = new Date();
    return dateKey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function hourOf(id) { return String(id).slice(0, 13); }
  function hourKeyNow() { var d = new Date(); return dateKey(d) + '_' + pad(d.getHours()); }
  function keyToDate(hk) {
    var p = String(hk).split('_');
    var d = p[0].split('-');
    return new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2]), Number(p[1] || 0), 0, 0, 0);
  }
  function msgOf(e) { return String((e && e.message) || e || '未知错误'); }

  /* ---------------- 配置（localStorage） ---------------- */
  function lsGet(k) { try { return localStorage.getItem('fuyao.' + k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem('fuyao.' + k, v == null ? '' : String(v)); } catch (e) {} }

  function apiKey() { return lsGet('key'); }
  function keyHintOf(k) { return k ? k.slice(0, 6) + '…' + k.slice(-4) : ''; }

  var snap = { total: 0, sizeKb: 0, lastError: lsGet('lastError') || null };

  /* 云端公开数据源：双源互为备份，Allow-Origin: * */
  var CLOUD_SOURCES = [
    // 顺序依据实测：fastly 的 @main 缓存最新；主域 jsDelivr 会落后约 1 天；
    // raw.githubusercontent 在浏览器里常被 ERR_ABORTED，只做最后兜底。
    'https://fastly.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs',
    'https://cdn.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs',
    'https://gcore.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs',
    'https://raw.githubusercontent.com/huuohuo/fuyao-hot/main/docs',
    'https://huuohuo.github.io/fuyao-hot'
  ];
  var CLOUD_MAX_NEW = 120;
  /* 东财 em 列补全：em 是 2026-12-04 15:00 才上线的，老版本同步的记录缺 emRank 字段。
     升级后对最近 EM_BACKFILL_LEN 条缺 emRank 的记录强制重下；新 cloudConvert 会写入该字段，不会死循环。 */
  var EM_BACKFILL_LEN = 72;
  var cloudState = {
    running: false, done: false, added: 0, skipped: 0, failed: 0,
    cloudTotal: 0, alreadyHave: 0, source: '', error: ''
  };

  window.Native = {
    version: VERSION,
    key: function () { return apiKey(); },
    setKey: function (k) { lsSet('key', k); },
    pref: function (k) { return lsGet('pref.' + k); },
    setPref: function (k, v) { lsSet('pref.' + k, v); },
    stats: function () {
      return JSON.stringify({
        configured: !!apiKey(),
        keyHint: keyHintOf(apiKey()),
        total: snap.total,
        sizeKb: snap.sizeKb,
        lastError: snap.lastError
      });
    },
    openUrl: function (u) {
      if (!u) return;
      window.open(u, '_blank');
    },
    cloudSync: function () { cloudSyncRun(); },
    cloudSyncStatus: function () { return JSON.stringify(cloudState); }
  };

  /* ---------------- IndexedDB ---------------- */
  var DB_NAME = 'fuyao_ios', STORE = 'rec', dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('浏览器不支持 IndexedDB'));
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('打开本地数据库失败')); };
    });
    return dbPromise;
  }
  function reqP(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function store(mode) {
    return openDb().then(function (d) { return d.transaction(STORE, mode).objectStore(STORE); });
  }
  /* 删除黑名单（tombstone）：iOS 版的数据是「本地抓 + 云端补」两头来的，
     只删 IndexedDB 的话，下一次 cloudSync 或补抓会把同一档又写回来 ——
     用户看到的就是「删了还在 / 删除用不了」。删过的 id 记在这里，任何写入都跳过。 */
  var DEL_KEY = 'fuyao.del';
  function delMap() {
    try { return JSON.parse(localStorage.getItem(DEL_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function delMark(ids) {
    var m = delMap();
    for (var i = 0; i < ids.length; i++) if (ids[i]) m[String(ids[i])] = Date.now();
    try { localStorage.setItem(DEL_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function isDeleted(id) { return !!delMap()[String(id)]; }
  window.__fuyaoDelInfo = {
    count: function () { return Object.keys(delMap()).length; },
    clear: function () { try { localStorage.removeItem(DEL_KEY); } catch (e) {} return true; },
    ids: function () { return Object.keys(delMap()); }
  };

  function dbGet(id) { return store('readonly').then(function (s) { return reqP(s.get(String(id))); }); }
  function dbPut(rec) {
    if (!rec || !rec.id) return Promise.resolve();
    if (isDeleted(rec.id)) return Promise.resolve();   // 删过的不再被同步/补抓写回
    return store('readwrite').then(function (s) { return reqP(s.put(rec)); });
  }
  function dbDel(id) { return store('readwrite').then(function (s) { return reqP(s.delete(String(id))); }); }
  function dbAll() { return store('readonly').then(function (s) { return reqP(s.getAll()); }); }

  var cachePromise = null;
  function loadAll(force) {
    if (force) cachePromise = null;
    if (!cachePromise) {
      cachePromise = dbAll().then(function (list) {
        list.sort(function (a, b) { return a.id < b.id ? 1 : a.id > b.id ? -1 : 0; });
        var bytes = 0;
        list.forEach(function (r) { bytes += r.__size || JSON.stringify(r).length; });
        snap.total = list.length;
        snap.sizeKb = Math.round(bytes / 1024);
        return list;
      }).catch(function (e) {
        snap.lastError = '读取本地记录失败：' + msgOf(e);
        return [];
      });
    }
    return cachePromise;
  }

  /* ---------------- 扶摇 API ---------------- */
  async function apiGet(pathname, params, key) {
    var url = new URL(pathname, BASE);
    Object.keys(params || {}).forEach(function (k) { url.searchParams.set(k, params[k]); });
    var r = await origFetch(url.toString(), {
      method: 'GET',
      headers: { 'X-api-key': key, Accept: 'application/json' }
    });
    var text = await r.text();
    if (r.status === 401 || r.status === 403) throw new Error('Key 无效或无权限（HTTP ' + r.status + '）');
    if (r.status === 429) throw new Error('调用频率超限（HTTP 429），稍后再试');
    if (!r.ok) throw new Error('HTTP ' + r.status + '：' + text.slice(0, 120));
    var json;
    try { json = JSON.parse(text); } catch (e) { throw new Error('返回不是合法 JSON'); }
    if (json.code !== 0) throw new Error('API code=' + json.code + '：' + (json.message || json.msg || '未知错误'));
    return json.data;
  }

  function normalizeStock(it, i) {
    var h = it.heat != null ? it.heat : it.hot_value != null ? it.hot_value : it.hot != null ? it.hot : it.score != null ? it.score : it.value;
    var p = it.price != null ? it.price : it.last_price != null ? it.last_price : it.close_price != null ? it.close_price : it.current_price;
    var c = it.changePct != null ? it.changePct : it.change_pct != null ? it.change_pct : it.price_change_ratio_pct != null ? it.price_change_ratio_pct : it.pct_chg != null ? it.pct_chg : it.change_ratio;
    var thscode = it.thscode || '';
    return {
      rank: it.rank != null ? it.rank : i + 1,
      ticker: it.ticker || '',
      thscode: thscode,
      name: it.name || '',
      price: p != null && p !== '' ? parseFloat(p) : null,
      changePct: c != null && c !== '' ? parseFloat(c) : null,
      heat: h != null && h !== '' ? parseFloat(h) : null,
      exchange: thscode.slice(-3) === '.SH' ? '沪' : thscode.slice(-3) === '.SZ' ? '深' : thscode.slice(-3) === '.BJ' ? '北' : ''
    };
  }

  /* ---------------- 抓取 ---------------- */
  var capturing = false;

  async function capture(reason) {
    if (capturing) return { ok: false, error: '正在抓取中' };
    var key = apiKey();
    if (!key) return { ok: false, error: '未配置 API Key' };
    capturing = true;
    try {
      var hot = await apiGet(API_HOT, { period: 'hour', limit: '100' }, key);
      var list = hot && hot.item;
      if (!Array.isArray(list)) throw new Error('热榜返回结构异常');
      var rows = list.slice(0, 100).map(normalizeStock);

      var codes = rows.map(function (s) { return s.thscode; }).filter(Boolean).join(',');
      if (codes) {
        try {
          var snapshot = await apiGet(API_SNAP, { thscodes: codes }, key);
          var map = {};
          ((snapshot && snapshot.item) || []).forEach(function (s) { map[s.thscode] = s; });
          rows.forEach(function (s) {
            var hit = map[s.thscode];
            if (!hit) return;
            if (hit.last_price != null) s.price = hit.last_price;
            if (hit.price_change_ratio_pct != null) s.changePct = hit.price_change_ratio_pct;
          });
        } catch (e) { /* 快照失败不影响主记录 */ }
      }

      var now = new Date();
      var id = dateKey(now) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes());
      var record = {
        id: id,
        sheetName: id,
        capturedAt: dateKey(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
        capturedAtIso: now.toISOString(),
        reason: reason || 'manual',
        count: rows.length,
        rows: rows
      };
      record.__size = JSON.stringify(record).length;
      await dbPut(record);
      snap.lastError = null;
      lsSet('lastError', '');
      await loadAll(true);
      return { ok: true, record: record };
    } catch (e) {
      var m = msgOf(e);
      snap.lastError = m;
      lsSet('lastError', m);
      return { ok: false, error: m };
    } finally {
      capturing = false;
    }
  }

  async function validateKey(key) {
    try {
      var r = await apiGet(API_HOT, { period: 'hour', limit: '1' }, key);
      if (!r || !Array.isArray(r.item)) throw new Error('校验返回结构异常');
    } catch (e) {
      var m = msgOf(e);
      return { ok: false, error: 'Key 校验失败：' + (key && m.indexOf(key) >= 0 ? m.split(key).join('***') : m) };
    }
    lsSet('key', key);
    lsSet('lastError', '');
    snap.lastError = null;
    return { ok: true, keyHint: keyHintOf(key) };
  }

  /* ---------------- 派生数据 ---------------- */
  function coverageOf(list, days) {
    var have = {};
    list.forEach(function (r) { have[hourOf(r.id)] = 1; });
    var keys = Object.keys(have).sort();
    var now = new Date();
    now.setMinutes(0, 0, 0);
    var start;
    if (days && days > 0) {
      start = new Date(now);
      start.setDate(start.getDate() - (days - 1));
      start.setHours(0, 0, 0, 0);
    } else if (keys.length) {
      start = keyToDate(keys[0]);
    } else {
      return { total: 0, covered: 0, missingCount: 0, coverage: 100, missing: [] };
    }
    var total = 0, covered = 0, missing = [];
    var c = new Date(start);
    while (c <= now) {
      var k = dateKey(c) + '_' + pad(c.getHours());
      total++;
      if (have[k]) covered++; else missing.push(k);
      c.setHours(c.getHours() + 1);
    }
    return {
      total: total, covered: covered, missingCount: total - covered,
      coverage: total ? Number(((covered / total) * 100).toFixed(1)) : 100,
      missing: missing.slice(-60)
    };
  }

  function statusOf(list) {
    var hours = {};
    list.forEach(function (r) { hours[hourOf(r.id)] = 1; });
    var cov = coverageOf(list, 7);
    return {
      ok: true,
      version: VERSION,
      port: 0,
      host: 'iPhone 本地',
      dataDir: '手机浏览器存储（IndexedDB）',
      configured: !!apiKey(),
      keyHint: keyHintOf(apiKey()),
      period: 'hour',
      limit: 100,
      running: !!apiKey(),
      capturing: capturing,
      lastCaptureAt: list.length ? list[0].capturedAt : null,
      lastError: snap.lastError,
      recordCount: list.length,
      recordedHours: Object.keys(hours).length,
      nextCaptureAt: '',
      nextCaptureLocal: '打开页面时',
      serverTime: nowText(),
      autostart: true,
      autostartMode: 'foreground',
      autostartBootLevel: true,
      autostartDetail: ['网页版：无后台定时，开「自动补抓」后打开页面会补记'],
      coverage7d: { total: cov.total, covered: cov.covered, missingCount: cov.missingCount, coverage: cov.coverage }
    };
  }

  async function listRecords(limitRaw) {
    var list = await loadAll();
    var all = String(limitRaw) === 'all' || String(limitRaw) === '0';
    var take = all ? list : list.slice(0, Number(limitRaw) || 60);
    return {
      ok: true,
      total: list.length,
      items: take.map(function (r) {
        return {
          id: r.id,
          sheetName: r.sheetName || r.id,
          capturedAt: r.capturedAt || r.id,
          count: r.count || (r.rows ? r.rows.length : 0),
          reason: r.reason || '',
          previewUrl: '/api/records/' + r.id,
          xlsxUrl: ''
        };
      })
    };
  }

  function trendOf(list, limit, top) {
    var ids = list.slice(0, limit).reverse();
    var times = [];
    var map = {};
    ids.forEach(function (rec, idx) {
      times.push({ id: rec.id, at: rec.capturedAt || rec.id, count: rec.count || 0 });
      (rec.rows || []).forEach(function (row) {
        var rank = Number(row.rank);
        if (!rank || rank > top) return;
        var s = map[row.ticker];
        if (!s) {
          s = { ticker: row.ticker, name: row.name, ranks: [], chg: [] };
          for (var j = 0; j < ids.length; j++) { s.ranks.push(null); s.chg.push(null); }
          map[row.ticker] = s;
        }
        s.ranks[idx] = rank;
        s.chg[idx] = row.changePct == null ? null : Number(row.changePct);
        if (row.name) s.name = row.name;
      });
    });
    return { ok: true, limit: limit, top: top, times: times, series: Object.keys(map).map(function (k) { return map[k]; }) };
  }

  /* ---------------- 导出 CSV ---------------- */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  async function exportCsv(days) {
    var list = await loadAll();
    if (days > 0) {
      var cut = new Date();
      cut.setDate(cut.getDate() - days + 1);
      cut.setHours(0, 0, 0, 0);
      var cutKey = dateKey(cut) + '_00';
      list = list.filter(function (r) { return hourOf(r.id) >= cutKey; });
    }
    if (!list.length) { alert('还没有记录'); return; }
    var lines = [HOT_HEADER.join(',')];
    list.slice().reverse().forEach(function (rec) {
      var at = rec.capturedAt || rec.id;
      (rec.rows || []).forEach(function (r) {
        lines.push([r.rank, r.ticker, r.name, r.price, r.changePct, r.heat, r.exchange, at].map(csvCell).join(','));
      });
    });
    var text = '\ufeff' + lines.join('\r\n');
    var name = '热榜汇总_' + list.length + '档.csv';
    try {
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 4000);
      alert('已导出「' + name + '」\n如果没看到下载，请在分享菜单里选「存储到文件」。');
    } catch (e) {
      alert('导出失败：' + msgOf(e));
    }
  }
  window.__exportCsv = exportCsv;

  /* ---------------- K 线 ---------------- */
  async function kline(code, days) {
    var key = apiKey();
    if (!/^[0-9]{6}\.(SH|SZ|BJ)$/.test(code)) return { ok: false, error: '股票代码格式不对' };
    if (!key) return { ok: false, error: '未配置 API Key' };
    var end = Date.now();
    var start = days > 0 ? end - Math.ceil(days * 1.7) * 86400000 : end - 9 * 365 * 86400000;
    var base = { thscode: code, interval: '1d', start: String(start), end: String(end) };
    try {
      var data;
      try { data = await apiGet(API_HIST, Object.assign({ adjust: 'forward' }, base), key); }
      catch (e) { data = await apiGet(API_HIST, base, key); }
      var items = ((data && data.item) || []).map(function (it) {
        return {
          t: Number(it.date_ms),
          o: Number(it.open_price),
          h: Number(it.high_price),
          l: Number(it.low_price),
          c: Number(it.close_price),
          v: it.volume != null ? Number(it.volume) : it.turnover != null ? Number(it.turnover) : 0
        };
      }).filter(function (x) { return x.t && isFinite(x.c) && x.c > 0; })
        .sort(function (a, b) { return a.t - b.t; });
      if (days > 0) items = items.slice(-days);
      return { ok: true, code: code, days: items.length, items: items };
    } catch (e) {
      return { ok: false, error: msgOf(e) };
    }
  }

  /* ---------------- 打开页面时自动补抓当前整点 ---------------- */
  var catchingUp = false;
  async function ensureCurrentHour() {
    if (catchingUp || !apiKey()) return;
    // 自动补抓默认关闭，用户在设置里开启后才补
    if (lsGet('pref.autoCatchUp') !== '1') return;
    catchingUp = true;
    try {
      var list = await loadAll();
      var hk = hourKeyNow();
      var hit = list.some(function (r) { return hourOf(r.id) === hk; });
      if (!hit) await capture('auto');
    } finally {
      catchingUp = false;
    }
  }
  setTimeout(function () { ensureCurrentHour(); }, 1200);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') setTimeout(ensureCurrentHour, 600);
  });

  /* ---------------- 云端公开数据同步 ---------------- */
  function cloudJsonOnce(base, rel) {
    if (!origFetch) return Promise.reject(new Error('浏览器不支持 fetch'));
    var url = base + '/' + rel + (rel.indexOf('?') >= 0 ? '&' : '?') + '_t=' + Date.now();
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 9000) : null;
    var args = { headers: { 'Accept': 'application/json' } };
    if (ctrl) args.signal = ctrl.signal;
    return origFetch(url, args).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }
  function cloudJson(base, rel) {
    // 网络抖动/限流常有短暂性：单源内重试 3 次
    return cloudJsonOnce(base, rel).catch(function () {
      return new Promise(function (done) { setTimeout(done, 300); })
        .then(function () { return cloudJsonOnce(base, rel); });
    }).catch(function () {
      return new Promise(function (done) { setTimeout(done, 600); })
        .then(function () { return cloudJsonOnce(base, rel); });
    });
  }

  function cloudIso(time) {
    var m = String(time || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    return m ? m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00+08:00' : '';
  }

  /* 时间 → 小时桶：云端抓取会抖动（10:03 这类），同一小时只留离整点最近的一条 */
  function hourBucket(s) {
    var str = String(s || '').replace(/_/g, ' ');
    var m = str.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})[:\-](\d{2})/);
    if (!m) return null;
    return { key: m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4], minute: Number(m[5]) };
  }

  /** 云端 {fields, rows:[[...]]} 转本地对象数组格式 */
  function cloudConvert(doc) {
    if (!doc || !Array.isArray(doc.rows) || !doc.rows.length) return null;
    var id = String(doc.id || '');
    if (!/^[0-9A-Za-z_\-]{4,40}$/.test(id)) return null;
    var f = Array.isArray(doc.fields) ? doc.fields : ['rank', 'code', 'name', 'price', 'chg', 'heat', 'ex'];
    function at(row, name, def) {
      var i = f.indexOf(name);
      return (i >= 0 && i < row.length && row[i] != null) ? row[i] : def;
    }
    var rows = doc.rows.map(function (row, i) {
      if (!Array.isArray(row)) return null;
      var code = String(at(row, 'code', ''));
      var ex = String(at(row, 'ex', ''));
      var suffix = ex === '沪' ? '.SH' : (ex === '京' || ex === '北' ? '.BJ' : '.SZ');
      return {
        rank: at(row, 'rank', i + 1),
        ticker: code,
        thscode: code ? code + suffix : '',
        name: String(at(row, 'name', '')),
        price: at(row, 'price', null),
        changePct: at(row, 'chg', null),
        heat: at(row, 'heat', null),
        exchange: ex,
        emRank: at(row, 'em', null),
        // 连板类型（首板/2板/3板…）：云端 13.7.15 起才带这一列，老档案没有就是空
        boardType: String(at(row, 'board', '') || '')
      };
    }).filter(Boolean);
    if (!rows.length) return null;
    var time = String(doc.time || id.replace('_', ' '));
    // 东财独有（同花顺榜外）的那几十只，13.7.15 起随记录一起下发；
    // 缺了它历史档的东财列只能排到 75，并集也就拼不到 125 行
    var emExtra = [];
    if (Array.isArray(doc.emExtra) && doc.emExtra.length) {
      emExtra = doc.emExtra.map(function (x) {
        if (!x || !x.code) return null;
        var suf = x.ex === '沪' ? '.SH' : (x.ex === '京' || x.ex === '北' ? '.BJ' : '.SZ');
        return {
          ticker: String(x.code),
          thscode: String(x.code) + suf,
          name: String(x.name || ''),
          price: x.price == null ? null : x.price,
          changePct: x.chg == null ? null : x.chg,
          heat: null,
          rank: null,
          emRank: x.em == null ? null : x.em,
          emRankChange: null,
          emHisChange: null,
          exchange: x.ex || (suf === '.SH' ? '沪' : suf === '.BJ' ? '北' : '深'),
          from: 'em'
        };
      }).filter(function (x) { return x && x.name; });
    }
    return {
      id: id, sheetName: id, capturedAt: time,
      capturedAtIso: cloudIso(time), reason: 'cloud',
      count: rows.length, rows: rows,
      emExtra: emExtra,
      emMeta: { at: time, count: emExtra.length, error: null }
    };
  }

  /** 只新增本机没有的 id，不覆盖已有数据；状态供页面轮询 */
  function cloudSyncRun() {
    if (cloudState.running) return;
    cloudState = {
      running: true, done: false, added: 0, skipped: 0, failed: 0,
      cloudTotal: 0, alreadyHave: 0, source: '', error: ''
    };
    var idx = null, base = '', errs = [];
    var p = Promise.resolve();
    CLOUD_SOURCES.forEach(function (s) {
      p = p.then(function () {
        if (idx) return;
        return cloudJson(s, 'times.json').then(function (d) {
          if (!d || !Array.isArray(d.times)) throw new Error('times.json 格式异常');
          idx = d;
          base = s;
        }, function (e) {
          errs.push(new URL(s).hostname + ': ' + msgOf(e));
        });
      });
    });
    p = p.then(async function () {
      if (!idx) {
        cloudState.error = '两个云端源都取不到：' + errs.join('；');
        return;
      }
      cloudState.source = base;
      cloudState.cloudTotal = idx.times.length;
      var list = await loadAll(true);
      var have = {};
      list.forEach(function (r) { have[r.id] = r; });

      /* 本机哪些小时已经有记录 → 这些小时整段不再从云端补（云端抖动 10:03 不会跟本地 10:00 并存） */
      var localHours = {};
      list.forEach(function (r) {
        var b = hourBucket(r.id);
        if (!b) return;
        if (localHours[b.key] === undefined || b.minute < localHours[b.key]) localHours[b.key] = b.minute;
      });

      cloudState.alreadyHave = idx.times.filter(function (t) {
        var id = t && t.id ? String(t.id) : '';
        return id && have[id];
      }).length;
      // 东财 em 补全：最近 EM_BACKFILL_LEN 条若已有但缺 emRank，强制重下
      var emIds = {};
      idx.times.slice(0, EM_BACKFILL_LEN).forEach(function (t) {
        var id = t && t.id ? String(t.id) : '';
        if (id && have[id]) {
          var rows = have[id].rows || [];
          if (!rows.length || !('emRank' in rows[0])) emIds[id] = 1;
        }
      });

      /* 云端同一小时可能有多条，只留离整点最近的那条 */
      var byHour = {}, noHour = [];
      idx.times.forEach(function (t) {
        var id = t && t.id ? String(t.id) : '';
        if (!/^[0-9A-Za-z_\-]{4,40}$/.test(id)) return;
        var b = hourBucket(t.time || id);
        if (!b) { noHour.push({ id: id }); return; }
        var cur = byHour[b.key];
        if (!cur || b.minute < cur.minute) byHour[b.key] = { id: id, minute: b.minute, key: b.key };
      });
      var picked = Object.keys(byHour).map(function (k) { return byHour[k]; }).concat(noHour);
      var skippedByHour = 0;
      var todo = picked.map(function (o) {
        if (o.key && localHours[o.key] !== undefined && !emIds[o.id]) { skippedByHour++; return ''; }
        return o.id;
      }).filter(function (id) {
        return id && (!have[id] || emIds[id]);
      }).slice(0, CLOUD_MAX_NEW);
      cloudState.skippedByHour = skippedByHour;
      for (var i = 0; i < todo.length; i++) {
        var id = todo[i], doc = null;
        for (var k = 0; k < CLOUD_SOURCES.length && !doc; k++) {
          try {
            var d = await cloudJson(CLOUD_SOURCES[k], 'records/' + encodeURIComponent(id) + '.json');
            if (d && Array.isArray(d.rows)) doc = d;
          } catch (e) {}
        }
        if (!doc) { cloudState.failed++; continue; }
        var rec = cloudConvert(doc);
        if (!rec) { cloudState.failed++; continue; }
        try {
          await dbPut(rec);
          cloudState.added++;
        } catch (e) {
          cloudState.failed++;
        }
      }
      await loadAll(true);
    });
    p.catch(function (e) { cloudState.error = msgOf(e); }).then(function () {
      cloudState.running = false;
      cloudState.done = true;
    });
  }

  /* ---------------- fetch 拦截 ---------------- */
  window.fetch = function (input, opts) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf('/api/') !== 0) {
      if (origFetch) return origFetch(input, opts);
      return Promise.resolve(resp({ ok: false, error: '离线' }, 503));
    }
    var qIdx = url.indexOf('?');
    var path = qIdx < 0 ? url : url.slice(0, qIdx);
    var qs = new URLSearchParams(qIdx < 0 ? '' : url.slice(qIdx + 1));
    var method = ((opts && opts.method) || 'GET').toUpperCase();

    return (async function () {
      try {
        if (path === '/api/status') return resp(statusOf(await loadAll()));

        if (path === '/api/records') return resp(await listRecords(qs.get('limit') || '60'));

        if (path === '/api/kline') {
          // days=0 表示取全部，只有参数缺失时才回退到 120
          var rawDays = qs.get('days');
          return resp(await kline(qs.get('code') || '', rawDays === null ? 120 : Number(rawDays)));
        }

        if (path === '/api/records/delete') {
          var delBody = {};
          try { delBody = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
          var ids = Array.isArray(delBody.ids) ? delBody.ids : [];
          var deleted = 0, bad = 0, ids2 = [];
          for (var i = 0; i < ids.length; i++) {
            if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}$/.test(ids[i])) { bad++; continue; }
            await dbDel(ids[i]);
            ids2.push(ids[i]);
            deleted++;
          }
          delMark(ids2);              // 记进黑名单，云同步/补抓不会再写回来
          await loadAll(true);
          return resp({ ok: true, deleted: deleted, bad: bad });
        }

        if (path.indexOf('/api/records/') === 0) {
          var id = decodeURIComponent(path.slice('/api/records/'.length));
          var rec = await dbGet(id);
          return rec ? resp({ ok: true, record: rec }) : resp({ ok: false, error: '记录不存在' }, 404);
        }

        if (path === '/api/trend') {
          var lim = Math.min(Math.max(Number(qs.get('limit')) || 24, 2), 168);
          var top = Math.min(Math.max(Number(qs.get('top')) || 20, 5), 100);
          return resp(trendOf(await loadAll(), lim, top));
        }

        if (path === '/api/coverage') {
          var days = Number(qs.get('days')) || 0;
          return resp(Object.assign({ ok: true }, coverageOf(await loadAll(), days)));
        }

        if (path === '/api/key') {
          if (method === 'DELETE') { lsSet('key', ''); return resp({ ok: true }); }
          var body = {};
          try { body = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
          var k = String(body.key || '').trim();
          if (!k) return resp({ ok: false, error: 'Key 不能为空' });
          return resp(await validateKey(k));
        }

        if (path === '/api/capture') {
          var r = await capture('manual');
          await loadAll(true);
          return resp(r);
        }

        if (path === '/api/export.xlsx') {
          await exportCsv(Number(qs.get('days')) || 0);
          return resp({ ok: true });
        }

        if (path === '/api/lan') return resp({ ok: false, error: '网页版没有局域网地址' });
        if (path.indexOf('/api/sync') === 0) return resp({ ok: false, error: '网页版暂不支持同步' });
      } catch (e) {
        return resp({ ok: false, error: msgOf(e) }, 500);
      }
      return resp({ ok: false, error: '本地版没有这个接口：' + path }, 404);
    })();
  };
})();

