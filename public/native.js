/* 手机本地版的「服务端」：把页面里的 /api/* 调用接到原生存储上
   这样同一套 dashboard / trend 界面不需要改逻辑就能离线跑 */
(function () {
  'use strict';
  /* 多页共用时可能被重复引入（notes.html 里是 document.write 注入），
     二次执行会在 fetch 上再包一层，直接挡掉。 */
  if (window.__fuyaoNativeBackend) return;
  window.__fuyaoNativeBackend = 1;
  var N = window.Native;
  if (!N) return;

  /* 清掉旧版留下的「电脑服务地址」。file:// 的 localStorage 跨版本共用，
     历史版本自动填进去的局域网 IP 会一直留在里面，把 /api/* 顶到
     够不着的电脑上，表现为「失败：网络不可用」。App 内只走本机后端。 */
  try { if (N.pref && N.pref('pcBase')) N.setPref('pcBase', ''); } catch (e) {}
  try { if (window.localStorage && localStorage.getItem('fuyao_pc_base')) localStorage.removeItem('fuyao_pc_base'); } catch (e) {}

  /* 原子笔记保存是异步原生请求：页面 fetch 等待这个回调再返回 */
  var notePending = {};
  window.__nativeNoteSaved = function (json) {
    var o;
    try { o = JSON.parse(json || '{}'); } catch (e) { o = { ok: false, error: '返回解析失败' }; }
    var id = o && o._id ? String(o._id) : '';
    var cb = id ? notePending[id] : null;
    if (!cb) return;
    delete notePending[id];
    cb(o);
  };

  /* 原子笔记读取/列表是异步原生请求：页面 fetch 等待这个回调再返回 */
  var notesReadPending = {};
  window.__nativeNotesJson = function (json) {
    var o;
    try { o = JSON.parse(json || '{}'); } catch (e) { o = { ok: false, error: '返回解析失败' }; }
    var id = o && o._id ? String(o._id) : '';
    var cb = id ? notesReadPending[id] : null;
    if (!cb) return;
    delete notesReadPending[id];
    cb(o);
  };

  /* 笔记诊断：列出每个端口真实的 HTTP 响应，页面据此判断卡在哪 */
  var notesDiagPending = {};
  window.__nativeNotesDiag = function (json) {
    var o;
    try { o = JSON.parse(json || '{}'); } catch (e) { o = { ok: false, error: '返回解析失败' }; }
    var id = o && o._id ? String(o._id) : '';
    var cb = id ? notesDiagPending[id] : null;
    if (!cb) return;
    delete notesDiagPending[id];
    cb(o);
  };

  window.nativeNotesDiag = function (timeoutMs) {
    if (typeof N.notesDiagAsync !== 'function') {
      return Promise.resolve({ ok: false, error: '当前 App 版本没有诊断能力，请装新版 APK' });
    }
    var cid = 'notediag_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (notesDiagPending[cid]) {
          delete notesDiagPending[cid];
          resolve({ ok: false, error: '诊断超时' });
        }
      }, timeoutMs || 12000);
      notesDiagPending[cid] = function (o) {
        clearTimeout(timer);
        resolve(o);
      };
      try { N.notesDiagAsync(cid); }
      catch (e) {
        clearTimeout(timer);
        delete notesDiagPending[cid];
        resolve({ ok: false, error: String(e && e.message || e) });
      }
    });
  };

  window.nativeNotesConfig = function () {
    try {
      if (typeof N.getNotesConfig === 'function') return JSON.parse(N.getNotesConfig() || '{}');
    } catch (e) {}
    return {};
  };

  window.nativeSetNotesConfig = function (obj) {
    try {
      if (typeof N.setNotesConfig === 'function') return JSON.parse(N.setNotesConfig(JSON.stringify(obj || {})) || '{}');
    } catch (e) {}
    return { ok: false, error: '当前 App 版本不支持保存笔记配置' };
  };

  function nativeNotesFetch(path, timeoutMs) {
    if (typeof N.notesGetAsync !== 'function') {
      /* 普通浏览器里没有 Native 桥，按原样走同源请求，别把网页端笔记打死 */
      if (typeof window.__fuyaoOrigFetch === 'function') return window.__fuyaoOrigFetch(path, { cache: 'no-store' });
      return Promise.resolve(resp({ ok: false, error: '当前 App 版本不支持笔记列表，请更新 APK' }, 501));
    }
    var cid = 'noteget_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (notesReadPending[cid]) {
          delete notesReadPending[cid];
          resolve(resp({ ok: false, error: '读取超时：手机笔记服务和电脑 8790 都没响应' }, 504));
        }
      }, timeoutMs || 26000);
      notesReadPending[cid] = function (o) {
        clearTimeout(timer);
        resolve(resp(o));
      };
      try {
        N.notesGetAsync(cid, path);
      } catch (e) {
        clearTimeout(timer);
        delete notesReadPending[cid];
        resolve(resp({ ok: false, error: String(e && e.message || e) }, 500));
      }
    });
  }

  var HOT_HEADER = ['排名', '股票代码', '股票名称', '现价', '当时涨幅(%)', '热度', '交易所', '抓取时间'];

  function resp(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function parseIds() {
    try { return JSON.parse(N.ids() || '[]'); } catch (e) { return []; }
  }
  function readRec(id) {
    var s = '';
    try { s = N.record(id); } catch (e) { return null; }
    if (!s) return null;
    try { return JSON.parse(s); } catch (e) { return null; }
  }
  function hourOf(id) { return String(id).slice(0, 13); }
  function nowText() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function hourKeyNow() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours());
  }
  function keyToDate(hk) {
    var p = String(hk).split('_');
    var d = p[0].split('-');
    return new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2]), Number(p[1] || 0), 0, 0, 0);
  }

  function coverage(days) {
    var have = {};
    parseIds().forEach(function (id) { have[hourOf(id)] = 1; });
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
      var k = c.getFullYear() + '-' + pad(c.getMonth() + 1) + '-' + pad(c.getDate()) + '_' + pad(c.getHours());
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

  function status() {
    var st = {};
    try { st = JSON.parse(N.stats() || '{}'); } catch (e) {}
    var ids = parseIds();
    var last = ids.length ? readRec(ids[0]) : null;
    var hours = {};
    ids.forEach(function (id) { hours[hourOf(id)] = 1; });
    var cov = coverage(7);
    return {
      ok: true,
      version: '9.8.8.9',
      port: 0,
      host: '手机本地',
      dataDir: '手机存储 / records',
      configured: !!st.configured,
      keyHint: st.keyHint || '',
      period: 'hour',
      limit: 100,
      running: !!st.configured,
      capturing: false,
      lastCaptureAt: last ? last.capturedAt : null,
      lastError: st.lastError || null,
      recordCount: ids.length,
      recordedHours: Object.keys(hours).length,
      nextCaptureAt: '',
      nextCaptureLocal: st.nextCaptureLocal || '',
      serverTime: nowText(),
      autostart: true,
      autostartMode: 'job',
      autostartBootLevel: true,
      autostartDetail: ['内置每小时定时任务（JobScheduler），重启后仍有效'],
      coverage7d: { total: cov.total, covered: cov.covered, missingCount: cov.missingCount, coverage: cov.coverage }
    };
  }

  function listRecords(limitRaw) {
    var all = String(limitRaw) === 'all' || String(limitRaw) === '0';
    var lim = all ? 0 : (Number(limitRaw) || 60);
    // 安卓：一次桥调用取全部摘要（原生只流式读到 rows 前，不读整份 JSON），
    // 避免开屏时逐条 readRec 跨桥传几十 MB 卡住 WebView
    if (N && N.recordsMeta) {
      var metaRaw = '';
      try { metaRaw = N.recordsMeta(lim); } catch (e) { metaRaw = ''; }
      if (metaRaw) {
        try {
          var pack = JSON.parse(metaRaw);
          var arr = pack.items || [];
          var out = new Array(arr.length);
          for (var k = 0; k < arr.length; k++) {
            var m = arr[k] || {};
            out[k] = {
              id: m.id,
              sheetName: m.sheetName || m.id,
              capturedAt: m.capturedAt || m.id,
              count: m.count || 0,
              reason: m.reason || '',
              previewUrl: '/api/records/' + m.id,
              xlsxUrl: ''
            };
          }
          return { ok: true, total: pack.total || arr.length, items: out };
        } catch (e2) {}
      }
    }
    var ids = parseIds();
    var take = all ? ids : ids.slice(0, Number(limitRaw) || 60);
    var items = [];
    take.forEach(function (id) {
      var rec = readRec(id) || {};
      items.push({
        id: id,
        sheetName: rec.sheetName || id,
        capturedAt: rec.capturedAt || id,
        count: rec.count || (rec.rows ? rec.rows.length : 0),
        reason: rec.reason || '',
        previewUrl: '/api/records/' + id,
        xlsxUrl: ''
      });
    });
    return { ok: true, total: ids.length, items: items };
  }

  function trend(limit, top) {
    var ids = parseIds().slice(0, limit).reverse();
    var times = [];
    var map = {};
    ids.forEach(function (id, idx) {
      var rec = readRec(id) || {};
      times.push({ id: id, at: rec.capturedAt || id, count: rec.count || 0 });
      var rows = rec.rows || [];
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var rank = Number(row.rank);
        if (!rank || rank > top) continue;
        var s = map[row.ticker];
        if (!s) {
          s = { ticker: row.ticker, name: row.name, ranks: [], chg: [] };
          for (var j = 0; j < ids.length; j++) { s.ranks.push(null); s.chg.push(null); }
          map[row.ticker] = s;
        }
        s.ranks[idx] = rank;
        s.chg[idx] = row.changePct == null ? null : Number(row.changePct);
        if (row.name) s.name = row.name;
      }
    });
    return { ok: true, limit: limit, top: top, times: times, series: Object.keys(map).map(function (k) { return map[k]; }) };
  }

  function doCapture() {
    return new Promise(function (resolve) {
      window.__nativeCapture = function (json) {
        window.__nativeCapture = null;
        var r;
        try { r = JSON.parse(json); } catch (e) { r = { ok: false, error: '回调解析失败' }; }
        resolve(resp(r));
      };
      N.captureAsync();
    });
  }

  /* 手机端按「记录档位」取对应交易日涨停池。
     原生 LimitLite.dayForRecord 负责按日期抓东财池并缓存（盘前/周末自动回退上一交易日）；
     这里只做记录时点口径：盘前用上一交易日全池，盘中按该档涨跌幅筛选，收盘后全池。
     旧版把「最新一份缓存」直接当任一档结果，日期对不上就整列 —，已删除。 */
  function limitPctForQuote(code, name) {
    var c = String(code || '');
    var n = String(name || '').replace(/\s+/g, '');
    if (/^(300|301|688|689)/.test(c)) return 20;
    if (/^(4|8|92)/.test(c)) return 30;
    if (/ST/i.test(n)) return 5;
    return 10;
  }
  function isLimitUpQuote(row) {
    if (!row) return false;
    var chg = Number(row.changePct);
    if (!isFinite(chg)) return false;
    var name = String(row.name || '').replace(/\s+/g, '');
    if (/^[NC]/.test(name)) return false;
    var lim = limitPctForQuote(row.ticker, name);
    var tol = lim >= 30 ? 0.8 : 0.45;
    return chg >= lim - tol && chg <= lim + tol;
  }
  function limitEntry(x, inferred) {
    return {
      streak: x.streak || 1,
      reason: x.reason || '',
      name: x.name || '',
      statLabel: x.statLabel || (x.statDays && x.statBoards ? x.statDays + '天' + x.statBoards + '板' : ''),
      firstSealAt: x.firstSealAt || '',
      breakCount: x.breakCount || 0,
      inferred: inferred ? 1 : 0
    };
  }
  function buildLimitDay(snap, day, recordId, phase) {
    snap = snap || {};
    var up = snap.limitUp || [];
    var map = {};
    for (var i = 0; i < up.length; i++) {
      var x = up[i];
      if (!x || !x.code) continue;
      map[String(x.code)] = limitEntry(x, 0);
    }
    var td = snap.tradeDate ? String(snap.tradeDate) : '';
    var from = td.length === 8 ? (td.slice(0, 4) + '-' + td.slice(4, 6) + '-' + td.slice(6, 8)) : String(snap.id || '').slice(0, 10);
    var mode = phase || 'close';
    var inferredCount = 0;
    function empty(m) {
      return { ok: true, date: day || '', sid: snap.id || '', recordId: recordId || '', from: from, tradeDate: td, count: 0, map: {}, mode: m || 'unavailable', inferred: 0 };
    }
    if (recordId) {
      var recDate = recordId.slice(0, 10);
      if (mode === 'preopen') {
        /* 盘前看的是上一交易日涨停池；不能把当天早盘池误当昨日，也不要求 from === 当天 */
        if (!from || from >= recDate) return empty('unavailable');
      } else {
        var wd = new Date(recDate + 'T00:00:00').getDay();
        var isWeekend = (wd === 0 || wd === 6);
        if (!from || (from !== recDate && !isWeekend)) return empty('unavailable');
        if (from !== recDate && from > recDate) return empty('unavailable');
      }
      if (mode === 'intraday' && from === recDate) {
        var rec = readRec(recordId);
        var rows = (rec && Array.isArray(rec.rows)) ? rec.rows : [];
        if (rows.length) {
          var byCode = {};
          rows.forEach(function (r) { if (r && r.ticker) byCode[String(r.ticker)] = r; });
          Object.keys(map).forEach(function (code) {
            var row = byCode[code];
            if (row && !isLimitUpQuote(row)) delete map[code];
          });
          /* 炸板池里当时仍封板的票补回（东财 ZT 收盘池会把炸板票挪走） */
          (snap.broken || []).forEach(function (b) {
            if (!b || !b.code) return;
            var code = String(b.code), row = byCode[code];
            if (!map[code] && row && isLimitUpQuote(row)) {
              map[code] = limitEntry({ streak: b.streak || 1, reason: b.industry || '', name: b.name || row.name || '', firstSealAt: b.firstSealAt || '', breakCount: b.breakCount || 0 }, 1);
              inferredCount++;
            }
          });
          rows.forEach(function (r) {
            if (!r || !r.ticker) return;
            var code = String(r.ticker);
            if (!map[code] && isLimitUpQuote(r)) {
              map[code] = limitEntry({ streak: 1, reason: '', name: r.name || code }, 1);
              inferredCount++;
            }
          });
        }
      } else if (mode === 'close' && from === recDate) {
        /* 收盘后缺的少数票按行情涨停补，和电脑端收盘档一致 */
        var crec = readRec(recordId);
        var crows = (crec && Array.isArray(crec.rows)) ? crec.rows : [];
        for (var ci = 0; ci < crows.length; ci++) {
          var cr = crows[ci];
          if (!cr || !cr.ticker) continue;
          var ccode = String(cr.ticker);
          if (!map[ccode] && isLimitUpQuote(cr)) {
            map[ccode] = limitEntry({ streak: 1, reason: '', name: cr.name || ccode }, 1);
            inferredCount++;
          }
        }
      }
    }
    return {
      ok: true, date: day || '', sid: snap.id || '', recordId: recordId || '',
      from: from, tradeDate: td, count: Object.keys(map).length, map: map,
      mode: mode, inferred: inferredCount
    };
  }

  var limitDayPending = {};
  window.__nativeLimitDay = function (json) {
    var r;
    try { r = JSON.parse(json || '{}'); } catch (e) { r = { ok: false, error: '连板返回解析失败' }; }
    var rid = r && r.recordId ? String(r.recordId) : '';
    var list = limitDayPending[rid];
    if (!list || !list.length) return;
    delete limitDayPending[rid];
    list.forEach(function (cb) { cb(r); });
  };

  function doLimitDay(recordId, day) {
    var recId = recordId || '';
    var dyDay = day || (recId ? recId.slice(0, 10) : '');
    var rid = recId || (dyDay + '_15-00');
    var phase = 'close';
    if (recId) {
      var hm = recId.slice(11, 16).replace('-', ':');
      phase = hm && hm < '09:30' ? 'preopen' : (hm && hm < '15:00' ? 'intraday' : 'close');
    }
    if (typeof N.limitDayAsync === 'function') {
      return new Promise(function (resolve) {
        if (limitDayPending[rid]) { limitDayPending[rid].push(resolve); return; }
        limitDayPending[rid] = [resolve];
        setTimeout(function () {
          var wait = limitDayPending[rid];
          if (!wait) return;
          delete limitDayPending[rid];
          wait.forEach(function (cb) { cb({ ok: false, error: '取连板超时，检查网络后重试' }); });
        }, 20000);
        try {
          N.limitDayAsync(rid);
        } catch (e) {
          var cbs = limitDayPending[rid];
          delete limitDayPending[rid];
          cbs.forEach(function (cb) { cb({ ok: false, error: String(e && e.message || e) }); });
        }
      }).then(function (r) {
        if (!r || !r.ok || !r.snapshot) {
          return {
            ok: true, date: dyDay, sid: '', recordId: recId,
            from: '', tradeDate: '', count: 0, map: {},
            mode: 'error', error: (r && r.error) || '连板数据不可用'
          };
        }
        return buildLimitDay(r.snapshot, dyDay, recId, phase);
      });
    }
    /* 旧 APK 没有按日取数接口：退回最新缓存，但 buildLimitDay 会校验日期，日期不符不冒充 */
    return doLimitCapture().then(function (res) { return res.json(); }).then(function (j) {
      var snap = j && (j.snapshot || j.latest || j);
      return buildLimitDay(snap, dyDay, recId, phase);
    }).catch(function (e) {
      return { ok: true, date: dyDay, sid: '', recordId: recId, from: '', tradeDate: '', count: 0, map: {}, mode: 'error', error: String(e && e.message || e) };
    });
  }

  function doLimitCapture() {
    // 有缓存先秒回，同时后台刷新，下次进来就是新的（首次无缓存才等网络）
    try {
      var c = JSON.parse(N.limitCached() || '{}');
      if (c && c.ok && c.snapshot) {
        try { N.limitRefreshAsync(); } catch (e) {}
        return Promise.resolve(resp(c));
      }
    } catch (e) {}
    return new Promise(function (resolve) {
      window.__nativeLimit = function (json) {
        window.__nativeLimit = null;
        var r;
        try { r = JSON.parse(json); } catch (e) { r = { ok: false, error: '回调解析失败' }; }
        resolve(resp(r));
      };
      N.limitRefreshAsync();
    });
  }

  function doConcepts(codes) {
    return new Promise(function (resolve) {
      window.__nativeConcepts = function (json) {
        window.__nativeConcepts = null;
        var r;
        try { r = JSON.parse(json); } catch (e) { r = { ok: false, map: {} }; }
        resolve(resp(r));
      };
      N.conceptsAsync(codes);
    });
  }

  function saveKey(key) {
    return new Promise(function (resolve) {
      window.__nativeKey = function (json) {
        window.__nativeKey = null;
        var r;
        try { r = JSON.parse(json); } catch (e) { r = { ok: false, error: '回调解析失败' }; }
        resolve(resp(r));
      };
      N.validateAsync(key);
    });
  }

  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv(days) {
    var ids = parseIds();
    if (days > 0) {
      var cut = new Date();
      cut.setDate(cut.getDate() - days + 1);
      cut.setHours(0, 0, 0, 0);
      var cutKey = cut.getFullYear() + '-' + pad(cut.getMonth() + 1) + '-' + pad(cut.getDate()) + '_00';
      ids = ids.filter(function (id) { return hourOf(id) >= cutKey; });
    }
    if (!ids.length) {
      alert('还没有记录');
      return;
    }
    var lines = [HOT_HEADER.join(',')];
    for (var i = ids.length - 1; i >= 0; i--) {
      var rec = readRec(ids[i]);
      if (!rec) continue;
      var at = rec.capturedAt || ids[i];
      (rec.rows || []).forEach(function (r) {
        lines.push([
          r.rank, r.ticker, r.name, r.price, r.changePct, r.heat, r.exchange, at
        ].map(csvCell).join(','));
      });
    }
    var name = '热榜汇总_' + ids.length + '档.csv';
    var path = N.saveText(name, lines.join('\n'));
    if (path) alert('已导出到：' + path + '\n共 ' + (lines.length - 1) + ' 行');
    else alert('导出失败（没有存储权限或系统限制）');
  }
  window.__exportCsv = exportCsv;

  // ---------- fetch 拦截 ----------
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.__fuyaoOrigFetch = origFetch;

  window.fetch = function (input, opts) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    /* 没有 Native 桥（普通浏览器 / 电脑网页）时完全不接管，直接用原生 fetch */
    if (typeof N.notesGetAsync !== 'function' && typeof N.notesSaveAsync !== 'function' && typeof N.status !== 'function') {
      if (origFetch) return origFetch(input, opts);
    }
    if (url.indexOf('/api/') !== 0) {
      if (origFetch) return origFetch(input, opts);
      return Promise.resolve(resp({ ok: false, error: '离线' }, 503));
    }
    var qIdx = url.indexOf('?');
    var path = qIdx < 0 ? url : url.slice(0, qIdx);
    var qs = new URLSearchParams(qIdx < 0 ? '' : url.slice(qIdx + 1));
    var method = ((opts && opts.method) || 'GET').toUpperCase();

    try {
      if ((path === '/api/notes/list' || path === '/api/notes/read') && method === 'GET') {
        return nativeNotesFetch(url, 26000);
      }

      if (path === '/api/notes/save' && method === 'POST') {
        if (typeof N.notesSaveAsync !== 'function') {
          return Promise.resolve(resp({ ok: false, error: '当前 App 版本不支持原子笔记，请更新 APK' }, 501));
        }
        var nb = {};
        try { nb = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
        var cid = 'note_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        return new Promise(function (resolve) {
          var timer = setTimeout(function () {
            if (notePending[cid]) {
              delete notePending[cid];
              resolve(resp({ ok: false, error: '保存超时，检查电脑端 8790 和原子笔记服务' }, 504));
            }
          }, 20000);
          notePending[cid] = function (o) {
            clearTimeout(timer);
            resolve(resp(o));
          };
          try {
            N.notesSaveAsync(cid, nb.title || '', nb.content || '', nb.folder || '复盘预案');
          } catch (e) {
            clearTimeout(timer);
            delete notePending[cid];
            resolve(resp({ ok: false, error: String(e && e.message || e) }, 500));
          }
        });
      }

      if (path === '/api/status') return Promise.resolve(resp(status()));

      if (path === '/api/limit/capture') return doLimitCapture();

      if (path === '/api/limit') {
        var lc = '';
        try { lc = N.limitCached(); } catch (e) { lc = ''; }
        var lco;
        try { lco = JSON.parse(lc); } catch (e) { lco = { ok: false }; }
        if (lco && lco.ok) {
          var latest = lco.latest || lco;
          return Promise.resolve(resp({ ok: true, series: [], latest: latest, items: [] }));
        }
        return doLimitCapture().then(function (r) { return r.json(); }).then(function (j) {
          return resp({ ok: true, series: [], latest: j.latest || j.snapshot || j, items: [] });
        });
      }

      if (path === '/api/limit/snapshot') {
        var sid = qs.get('id') || '';
        var sc = '';
        try { sc = N.limitCached(); } catch (e) { sc = ''; }
        var sco;
        try { sco = JSON.parse(sc); } catch (e) { sco = { ok: false }; }
        if (sco && sco.ok && sco.snapshot && (!sid || sid === sco.snapshot.id)) {
          return Promise.resolve(resp({ ok: true, snapshot: sco.snapshot }));
        }
        return Promise.resolve(resp({ ok: false, error: '本地没有这条快照' }));
      }

      if (path === '/api/limit/day') {
        var dyId = qs.get('id') || '';
        var dyDay = qs.get('date') || (dyId ? dyId.slice(0, 10) : '');
        return doLimitDay(dyId, dyDay).then(function (o) { return resp(o); });
      }

      if (path === '/api/concepts') return doConcepts(qs.get('codes') || '');

      if (path === '/api/records') return Promise.resolve(resp(listRecords(qs.get('limit') || '60')));

      /* 高频页紧凑区间数据：按时间过滤 + 分批让出主线程，避免 600 档同步 JSON.parse 卡死界面 */
      if (path === '/api/records/range') {
        var rangeLimit = Math.min(Math.max(Number(qs.get('limit')) || 600, 1), 600);
        var rangeFromRaw = qs.get('from'), rangeToRaw = qs.get('to');
        var hasFrom = rangeFromRaw !== null && rangeFromRaw !== '' && isFinite(Number(rangeFromRaw));
        var hasTo = rangeToRaw !== null && rangeToRaw !== '' && isFinite(Number(rangeToRaw));
        var fromMs = hasFrom ? Number(rangeFromRaw) : -Infinity;
        var toMs = hasTo ? Number(rangeToRaw) : Infinity;
        var allIds = parseIds();
        var picked = [];
        for (var ri = 0; ri < allIds.length; ri++) {
          var rid0 = allIds[ri];
          var rm = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(String(rid0));
          if (!rm) continue;
          var rt = new Date(+rm[1], +rm[2] - 1, +rm[3], +rm[4], +rm[5]).getTime();
          if (!isFinite(rt)) continue;
          if (hasFrom && rt < fromMs) continue;
          if (hasTo && rt > toMs) continue;
          picked.push({ id: rid0, t: rt });
        }
        picked.sort(function (a, b) { return a.t - b.t; });
        var truncated = picked.length > rangeLimit;
        if (truncated) picked = picked.slice(-rangeLimit);
        return new Promise(function (resolve) {
          var times = [], rows = [], idx = 0;
          function step() {
            var end = Math.min(idx + 12, picked.length);
            for (; idx < end; idx++) {
              var id = picked[idx].id;
              var rec = readRec(id);
              if (!rec) continue;
              times.push({ id: id, at: rec.capturedAt || id, count: rec.count || 0 });
              var out = [];
              var srcRows = Array.isArray(rec.rows) ? rec.rows : [];
              for (var j = 0; j < srcRows.length; j++) {
                var row = srcRows[j];
                if (!row || !row.ticker) continue;
                var rank = row.rank != null && row.rank !== '' && isFinite(Number(row.rank)) ? Number(row.rank) : null;
                var emRank = row.emRank != null && row.emRank !== '' && isFinite(Number(row.emRank)) ? Number(row.emRank) : null;
                if (rank == null && emRank == null) continue;
                var chg = row.changePct != null && row.changePct !== '' && isFinite(Number(row.changePct)) ? Number(row.changePct) : null;
                out.push([String(row.ticker), row.name || '', rank, emRank, chg]);
              }
              rows.push(out);
            }
            if (idx < picked.length) { setTimeout(step, 0); return; }
            resolve(resp({ ok: true, times: times, rows: rows, truncated: truncated }));
          }
          step();
        });
      }

      if (path === '/api/kline') {
        var kc = qs.get('code') || '';
        // days=0 是「取全部」的合法值，不能用 || 120 把它吞成 120 根
        var kdRaw = qs.get('days');
        var kd = kdRaw === null ? 120 : Number(kdRaw);
        var ks = '';
        try { ks = N.kline(kc, kd); } catch (e) { ks = '{"ok":false,"error":"原生取 K 线失败"}'; }
        var ko;
        try { ko = JSON.parse(ks); } catch (e) { ko = { ok: false, error: 'K 线数据解析失败' }; }
        return Promise.resolve(resp(ko));
      }

      if (path === '/api/records/delete') {
        var delBody = {};
        try { delBody = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
        var delIds = Array.isArray(delBody.ids) ? delBody.ids : [];
        var out = '{"ok":false,"error":"原生删除不可用"}';
        try { out = N.deleteRecords(JSON.stringify(delIds)); } catch (e) {}
        var parsed;
        try { parsed = JSON.parse(out); } catch (e) { parsed = { ok: false, error: '返回解析失败' }; }
        return Promise.resolve(resp(parsed));
      }

      if (path.indexOf('/api/records/') === 0) {
        var id = decodeURIComponent(path.slice('/api/records/'.length));
        var rec = readRec(id);
        return Promise.resolve(rec ? resp({ ok: true, record: rec }) : resp({ ok: false, error: '记录不存在' }, 404));
      }

      if (path === '/api/trend') {
        var lim = Math.min(Math.max(Number(qs.get('limit')) || 24, 2), 168);
        var top = Math.min(Math.max(Number(qs.get('top')) || 20, 5), 100);
        return Promise.resolve(resp(trend(lim, top)));
      }

      if (path === '/api/coverage') {
        var days = Number(qs.get('days')) || 0;
        return Promise.resolve(resp(Object.assign({ ok: true }, coverage(days))));
      }

      if (path === '/api/key') {
        if (method === 'DELETE') { N.setKey(''); return Promise.resolve(resp({ ok: true })); }
        var body = {};
        try { body = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
        var k = String(body.key || '').trim();
        if (!k) return Promise.resolve(resp({ ok: false, error: 'Key 不能为空' }));
        return saveKey(k);
      }

      if (path === '/api/capture') return doCapture();

      if (path === '/api/export.xlsx') {
        exportCsv(Number(qs.get('days')) || 0);
        return Promise.resolve(resp({ ok: true }));
      }
    } catch (e) {
      return Promise.resolve(resp({ ok: false, error: String(e && e.message || e) }, 500));
    }
    return Promise.resolve(resp({ ok: false, error: '本地版没有这个接口：' + path }, 404));
  };
})();
