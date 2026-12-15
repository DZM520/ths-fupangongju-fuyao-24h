/* 排名走势图（bump chart）· 纯手写 SVG，无第三方依赖
   数据来自 /api/trend?from=<ms>&to=<ms>&top=<名次上限>（或 all 时用 limit）
   页面：/trend  支持参数 ?top=30&hours=24 / ?top=30&from=<ms>&to=<ms> */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  // rangeMode: 'quick'（hours）| 'custom'（from/to 时间戳）| 'all'
  var state = { top: 20, hours: 24, from: 0, to: 0, rangeMode: 'quick',
    data: null, hidden: new Set(), query: '', resetScroll: true, pick: -1,
    focus: '', boardMap: null, downSet: null, src: 'ths', sortBy: 'cnt' /* 排序口径：cnt=按上榜档数 / enterN=按进前N名档数 */ };   /* src: ths=同花顺名次 / em=东财名次 */
  var freqRankN = 10; // 高频榜「前N名X档」列统计口径（默认前10名）
  var customOpen = false;
  var colorCache = new Map();
  var colorSeq = 0;

  /* 外观：与总览/连板页共用 fuyao_dash_theme（背景/壁纸）。走势页只读应用、绝不写回，
     防止任何场景把壁纸配置覆盖掉；别的页面改主题时通过 storage 事件实时跟随 */
  var TKEY = 'fuyao_dash_theme';
  var TDEF = { color: '#4fc3f7', bgType: 'default', pureColor: '#16213e',
    gradient: 'linear-gradient(135deg,#1a1a2e 0%,#16213e 50%,#0f3460 100%)', imageDataUrl: '', opacity: 0.7 };
  var T = {};
  function relLum(hex) {
    var c = String(hex || '').replace('#', '');
    var h = c.length === 3 ? c[0]+c[0]+c[1]+c[1]+c[2]+c[2] : c;
    if (h.length !== 6) return 0.05;
    var ch = function (i) { return parseInt(h.substr(i, 2), 16) / 255; };
    var f = function (v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(ch(0)) + 0.7152 * f(ch(2)) + 0.0722 * f(ch(4));
  }
  function tLum() {
    if (T.bgType === 'pure') return relLum(T.pureColor);
    if (T.bgType === 'gradient') {
      var m = String(T.gradient).match(/#[0-9a-fA-F]{3,6}/g);
      return m && m.length ? m.reduce(function (s, c) { return s + relLum(c); }, 0) / m.length : 0.05;
    }
    if (T.bgType === 'image') return (T._imgLum != null ? T._imgLum : 0.5) * (T.opacity != null ? T.opacity : 0.7);
    return 0.05;
  }
  function tLoad() {
    T = {};
    for (var k in TDEF) T[k] = TDEF[k];
    try { var v = localStorage.getItem(TKEY); if (v) { var o = JSON.parse(v); for (var k2 in o) T[k2] = o[k2]; } } catch (e) {}
  }
  function tApply() {
    var b = document.body;
    b.classList.toggle('bg-default', T.bgType === 'default');
    b.style.removeProperty('--bg-image'); b.style.removeProperty('--bg'); b.style.removeProperty('--bg-overlay');
    if (T.bgType === 'pure') {
      b.style.setProperty('--bg', T.pureColor);
    } else if (T.bgType === 'gradient') {
      b.style.setProperty('--bg', '#0b1220');
      b.style.setProperty('--bg-image', T.gradient);
    } else if (T.bgType === 'image' && T.imageDataUrl) {
      b.style.setProperty('--bg', '#0b1220');
      b.style.setProperty('--bg-image', 'url("' + T.imageDataUrl + '")');
      b.style.setProperty('--bg-overlay', 'rgba(0,0,0,' + (1 - T.opacity).toFixed(2) + ')');
    }
    b.classList.toggle('on-light', tLum() > 0.5);
  }
  window.addEventListener('storage', function (e) { if (e.key === TKEY) { tLoad(); tApply(); } });
  tLoad(); tApply();

  /* 页面跳转统一入口。
     电脑版走根路径 /xxx；App 内是 file://（安卓 assets）或 /ios/ 子目录（iPhone 单文件页），
     根路径会被解析成磁盘根目录或下载站根目录 至 白屏/黑屏，必须用同目录相对文件名。 */
  function localMode() {
    if (/\/ios\//.test(location.pathname)) return 'ios';
    if (location.protocol === 'file:') return 'file';
    return 'web';
  }
  function recHref(id) {
    var qs = new URLSearchParams(location.search);
    qs.set('rec', id);
    var q = '?' + qs.toString();
    var m = localMode();
    if (m === 'web') return '/' + q;
    return (m === 'ios' ? 'index.html' : 'dashboard.html') + q;
  }
  function goPage(p) {
    var m = localMode();
    if (p === '/heat.html' || p === '/heat') {
      location.href = m === 'web' ? '/heat.html' : 'heat.html' + location.search;
      return;
    }
        if (p === '/') {
      location.href = m === 'web' ? '/' : (m === 'ios' ? 'index.html' + location.search : 'dashboard.html');
      return;
    }
    if (p === '/limit') {
      location.href = m === 'web' ? '/limit' : 'limit.html' + location.search;
      return;
    }
    if (p === '/trend') {
      location.href = m === 'web' ? '/trend' : 'trend.html' + location.search;
      return;
    }
    if (p === '/tool/') {
      location.href = m === 'web' ? '/tool/' : 'tool/index.html' + location.search;
      return;
    }
    if (p === '/ai/') {
      location.href = m === 'web' ? '/ai/' : 'ai.html' + location.search;
      return;
    }
    if (p === '/freq/' || p === '/freq') {
      location.href = m === 'web' ? '/freq.html' : 'freq.html' + location.search;
      return;
    }
    location.href = p;
  }
  window.goPage = window.__fuyaoWrapGo ? window.__fuyaoWrapGo(goPage) : goPage;
  window.recHref = recHref;

  var qs = new URLSearchParams(location.search);
  var t0 = Number(qs.get('top'));
  if (isFinite(t0) && t0 >= 5 && t0 <= 100) state.top = Math.round(t0);
  // 兼容旧的 ?limit=N（档数）：换算成近 N 档不能精确对应时间，这里按档数近似给个 hours
  var qFrom = Number(qs.get('from'));
  var qTo = Number(qs.get('to'));
  if (isFinite(qFrom) && isFinite(qTo) && qFrom > 0 && qTo > qFrom) {
    state.rangeMode = 'custom'; state.from = qFrom; state.to = qTo;
  } else {
    var qh = qs.get('hours');
    if (qh === 'all') { state.rangeMode = 'all'; }
    else {
      var hv = Number(qh);
      /* 接受任意合理小时数：高频页用 24/48/72/120/168（近1/2/3/5/7天），排名页沿用 6/12/24/72 */
      if (isFinite(hv) && hv > 0 && hv <= 720) state.hours = hv;
    }
  }
  // 手机上默认也是近 1 天（24h），区间按钮已去掉 6/12 小时档
  var narrow = window.matchMedia('(max-width:700px)').matches;
  if (narrow && !qs.get('hours') && !qs.get('from') && !qs.get('limit')) state.hours = 24;

  /* 设置记忆：上次看的名次上限 / 时间范围，下次进来沿用（URL 参数优先级最高） */
  var PREF_KEY = 'fuyao_freq_pref';
  (function () {
    if (qs.get('top') || qs.get('hours') || qs.get('from') || qs.get('limit')) return;
    try {
      var p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (!p) return;
      if (isFinite(p.top) && p.top >= 5 && p.top <= 100) state.top = Math.round(p.top);
      if (p.rangeMode === 'all') state.rangeMode = 'all';
      else if (p.rangeMode === 'quick' && [6, 12, 24, 72].indexOf(Number(p.hours)) >= 0) {
        state.rangeMode = 'quick'; state.hours = Number(p.hours);
      }
    } catch (e) {}
  })();
  function savePref() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        top: state.top, hours: state.hours, rangeMode: state.rangeMode
      }));
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function colorOf(ticker) {
    if (!colorCache.has(ticker)) {
      // 柔和配色：色相按 golden-angle 均匀采样，饱和度/亮度收敛，几十条线在深底上不打架
      var h = Math.round((colorSeq * 137.508 + 200) % 360);
      var l = 66 + (colorSeq % 2) * 4;
      colorCache.set(ticker, 'hsl(' + h + ',50%,' + l + '%)');
      colorSeq++;
    }
    return colorCache.get(ticker);
  }

  // 轻平滑折线（Catmull-Rom 至 cubic bezier，张力 0.2，段内平滑、断点分段），参考站 bump chart 观感
  function smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length < 3) return 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1) +
      (pts[1] ? 'L' + pts[1][0].toFixed(1) + ' ' + pts[1][1].toFixed(1) : '');
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6 * 0.4, c1y = p1[1] + (p2[1] - p0[1]) / 6 * 0.4;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6 * 0.4, c2y = p2[1] - (p3[1] - p1[1]) / 6 * 0.4;
      d += 'C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' +
        p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }

  function dayTime(at) {
    var s = String(at || '');
    if (s.length < 10) return s;
    var ymd = s.slice(0, 10);
    var tail = s.length >= 16 ? s.slice(10, 16).replace('T', ' ') : '';
    var d = new Date(ymd + 'T00:00:00');
    var wk = isNaN(d.getTime()) ? '' : ' 周' + '日一二三四五六'.charAt(d.getDay());
    return s.slice(5, 10) + wk + tail;
  }

  // 涨幅：跟名字并排显示，红涨绿跌（A 股习惯）
  function pctStr(v) {
    if (v == null || !isFinite(v)) return '';
    return (v >= 0 ? '+' : '') + Number(v).toFixed(2) + '%';
  }
  function pctColor(v, dim) {
    if (dim) return 'rgba(143,163,192,.75)';
    if (v == null || !isFinite(v)) return '#8fa3c0';
    if (v > 0) return '#ff5252';
    if (v < 0) return '#00e676';
    return '#8fa3c0';
  }
  // 涨幅后面的连板/跌停标注（只标注、不加表头）：连板≥2板显示「N板」，跌停显示「跌停」
  function boardMark(ticker) {
    var bm = state.boardMap || {}, ds = state.downSet || {};
    if (ds[ticker]) return { text: '跌停', color: '#00e676' };
    var b = bm[ticker];
    if (b) {
      var n = b.streak || 1;
      if (n >= 2) return { text: n + '板', color: '#ff9e40' };
      if (n === 1) return { text: '首板', color: '#ffd54f' };
    }
    return null;
  }

  function j(url) {
    // 与总览页一致：fetch 失败时收敛成失败对象，避免未处理的 Promise rejection
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; });
    }).catch(function () { return { ok: false, error: '网络不可用' }; });
  }
  // 连板/跌停映射：复用连板情绪快照（latest 含 streakMap 与 down），不新增服务端接口。
  // 拿不到时优雅降级——标签不带标记，走势图照常工作。3 分钟内复用缓存。
  var boardCache = null, boardCacheAt = 0;
  function fetchLimitBoards() {
    if (boardCache && Date.now() - boardCacheAt < 3 * 60 * 1000) return Promise.resolve(boardCache);
    return fetch('/api/limit/capture', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'preview' }), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .catch(function () { return {}; })
      .then(function (d) {
        var snap = (d && (d.snapshot || d.latest)) || {};
        var boardMap = {}, downSet = {};
        (snap.limitUp || []).forEach(function (x) {
          if (x && x.code) boardMap[x.code] = {
            statBoards: x.statBoards || 0, streak: x.streak || 1,
            statLabel: x.statLabel || '', statDays: x.statDays || 0 };
        });
        // preview 拿不到则回退收盘存档
        if (!Object.keys(boardMap).length && snap.streakMap) {
          var sm = snap.streakMap;
          for (var code in sm) boardMap[code] = { statBoards: (sm[code]||{}).streak || 1, streak: (sm[code]||{}).streak || 1 };
        }
        (snap.down || []).forEach(function (x) {
          if (!x) return;
          if (x.code) downSet[x.code] = true;
          if (x.name) { for (var t in boardMap) { if (boardMap[t].name === x.name) downSet[t] = true; } }
        });
        boardCache = { boardMap: boardMap, downSet: downSet };
        boardCacheAt = Date.now();
        return boardCache;
      });
  }

  // date + time 值至毫秒时间戳：起始默认 00:00，结束默认 23:59:59.999
  function dtVal(id) {
    var el = $(id);
    var v = el && el.value ? el.value : '';
    if (!v) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(v);
    if (!m) return null;
    var y = +m[1], mo = +m[2] - 1, d = +m[3];
    var isTo = id === 'rangeTo';
    var hh, mm;
    if (m[4] != null) {
      hh = +m[4]; mm = +m[5];
    } else {
      var tEl = $(isTo ? 'timeTo' : 'timeFrom');
      var tv = (tEl && tEl.value) || (isTo ? '23:59' : '00:00');
      var tm = /^(\d{1,2}):(\d{2})$/.exec(tv);
      hh = tm ? +tm[1] : (isTo ? 23 : 0);
      mm = tm ? +tm[2] : (isTo ? 59 : 0);
    }
    var t = isTo ? new Date(y, mo, d, hh, mm, 59, 999).getTime()
                 : new Date(y, mo, d, hh, mm, 0, 0).getTime();
    return isFinite(t) ? t : null;
  }
  function tsToLocalInput(ms, withTime) {
    var d = new Date(ms);
    function p(n) { return String(n).padStart(2, '0'); }
    var day = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    return withTime ? day + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) : day;
  }

  // 从记录 id（YYYY-MM-DD_HH-mm）解析本地时间，用于区间筛选
  function recTimeOfId(id) {
    var m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(String(id));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : NaN;
  }
  var recCache = new Map();   // id 至 完整记录，5 分钟内复用
  var MAX_SLOTS = 600;        // 一次最多画的档数（本机约 536 档，够用）

  // 并发（每批 8）拉取记录详情
  function fetchRecs(ids) {
    return new Promise(function (resolve) {
      var out = [], i = 0;
      function next() {
        if (i >= ids.length) { resolve(out); return; }
        var batch = ids.slice(i, i + 8); i += 8;
        Promise.all(batch.map(function (id) {
          if (recCache.has(id)) return Promise.resolve(recCache.get(id));
          return j('/api/records/' + encodeURIComponent(id)).then(function (r) {
            var rec = r.ok ? r.record : null;
            if (rec) recCache.set(id, rec);
            return rec;
          });
        })).then(function (rs) { out = out.concat(rs); next(); });
      }
      next();
    });
  }

  // 纯前端按区间构建走势数据：用现有 /api/records（相对路径，App/本机均可用），
  // 不依赖 /api/trend 是否支持 from/to，静态资源改动读盘即生效、无需重启服务。
  function buildLocal() {
    return j('/api/records?limit=all').then(function (meta) {
      if (!meta.ok) return null;
      var items = (meta.items || []).map(function (it) {
        return { id: it.id, at: it.capturedAt, t: recTimeOfId(it.id), count: it.count };
      }).filter(function (it) { return isFinite(it.t); });
      var lo, hi;
      if (state.rangeMode === 'custom') { lo = state.from; hi = state.to; }
      else if (state.rangeMode === 'all') { lo = -Infinity; hi = Infinity; }
      else { hi = Date.now(); lo = hi - state.hours * 3600 * 1000; }
      items = items.filter(function (it) { return it.t >= lo && it.t <= hi; });
      items.sort(function (a, b) { return a.t - b.t; });
      var truncated = items.length > MAX_SLOTS;
      if (truncated) items = items.slice(-MAX_SLOTS);
      if (items.length < 2) return { ok: true, times: [], series: [], truncated: truncated };
      return fetchRecs(items.map(function (it) { return it.id; })).then(function (recs) {
        var times = [], map = new Map(), n = items.length;
        items.forEach(function (it, idx) {
          var rec = recs[idx] || {};
          times.push({ id: it.id, at: rec.capturedAt || it.at, count: rec.count || 0 });
          ((rec && rec.rows) || []).forEach(function (row) {
            var rank = Number(row.rank);
            var emRank = row.emRank != null && row.emRank !== '' ? Number(row.emRank) : NaN;
            // 同花顺、东财两套名次各自独立取数：一边没上榜不影响另一边
            if (!isFinite(rank) && !isFinite(emRank)) return;
            var s = map.get(row.ticker);
            if (!s) {
              s = { ticker: row.ticker, name: row.name,
                ranks: new Array(n).fill(null), emRanks: new Array(n).fill(null),
                chg: new Array(n).fill(null) };
              map.set(row.ticker, s);
            }
            s.name = row.name || s.name;
            if (isFinite(rank)) s.ranks[idx] = rank;
            if (isFinite(emRank)) s.emRanks[idx] = emRank;
            s.chg[idx] = row.changePct != null ? Number(row.changePct) : null;
          });
        });
        return { ok: true, times: times, series: Array.from(map.values()), truncated: truncated };
      });
    });
  }

  function loadTrend() {
    savePref();
    var box = $('freqList');
    if (box) box.innerHTML = '<div class="sk-list">' + new Array(9).join('<div class="sk-row"></div>') + '</div>';
    return Promise.all([buildLocal(), fetchLimitBoards()]).then(function (rs) {
      var d = rs[0], bd = rs[1];
      if (bd) { state.boardMap = bd.boardMap; state.downSet = bd.downSet; }
      if (!d || !d.ok) {
        if (box) box.innerHTML = '<div class="empty">上榜数据加载失败</div>';
        return;
      }
      state.data = d;
      render();
    });
  }

  /* 走势图已移除（与排名页重复），这里只负责把数据交给上榜排行表 */
  function render() {
    var d = state.data;
    if (!d) { renderFreqBoard(null); return; }
    var n = d.times ? d.times.length : 0;
    if (!d.series || !d.series.length || n < 2) {
      renderFreqBoard(null);
      return;
    }
    renderFreqBoard(d, state.src === 'em');
  }


  /* ===== 高频上榜榜：按上榜次数排 TOP ===== */
  /* 各档时间的排名序列：紧凑名次 chip，悬停显示完整日期时刻与名次；最好名次高亮
     顺序：左→右 = 最新→最早（ranks/times 本身是按时间升序建的，所以这里倒着遍历） */
  function rankSeq(ranks, times, n, best, fN, stage) {
    var html = '';
    for (var i = n - 1; i >= 0; i--) {
      var r = ranks[i];
      /* 用 dayTime 而不是 shortTime：跨天区间只看 09:35 分不清是哪一天 */
      var at = times && times[i] ? dayTime(times[i].at) : '';
      if (r == null || !isFinite(r)) {
        html += '<i class="freq-rk empty" title="' + esc(at) + ' · 未上榜">·</i>';
        continue;
      }
      var isBest = (r === best);
      var isHot = (r <= fN);
      /* 超出顶部「前N名」的名次照实显示，但灰掉且不计入上榜档数 */
      var isOver = stage != null && r > stage;
      html += '<i class="freq-rk' + (isHot ? ' hot' : '') + (isBest ? ' best' : '') + (isOver ? ' over' : '') +
        '" title="' + esc(at) + ' · 第 ' + r + ' 名' + (isOver ? '（未进前' + stage + '）' : '') + '">' + r + '</i>';
    }
    return '<span class="freq-seq">' + html + '</span>';
  }

  function renderFreqBoard(d, useEm) {
    var box = $('freqList');
    if (!box) return;
    if (!d || !d.series || !d.series.length || !d.times || d.times.length < 2) {
      box.innerHTML = '<div class="empty">至少需要 2 档记录才能统计高频上榜</div>';
      return;
    }
    var n = d.times.length, stage = state.top;
    var fc = $('freqCount');
    var showN = fc ? (parseInt(fc.value, 10) || 20) : 20;
    /* 不再卡 50 条上限：输入多少显示多少，点「全部」给个足够大的数自然全出 */
    showN = Math.max(showN, 1);
    var fN = Math.min(Math.max(freqRankN, 1), stage); // 列统计N不超过顶部抓取上限

    var list = [];
    d.series.forEach(function (s) {
      var src = useEm ? (s.emRanks || []) : (s.ranks || []);
      var cnt = 0, best = 999, last = 999, first = 999;
      for (var i = 0; i < n; i++) {
        var r = src[i];
        if (r == null || !isFinite(r)) continue;
        /* 「上榜」= 进前 stage 名。超过 stage 的名次照实画在序列里，但不计入档数，
           否则几乎所有热门股都会满区间档数，排序退化成按最好名次。 */
        if (r > stage) continue;
        if (cnt === 0) first = r;
        cnt++;
        if (r < best) best = r;
        last = r;
      }
      if (cnt > 0) {
        var enterN = 0;
        for (var j = 0; j < n; j++) { var rr = src[j]; if (rr != null && isFinite(rr) && rr <= fN) enterN++; }
        // 东财侧统计：无论当前口径如何都算出来，供这一列展示
        var emCnt = 0, emBest = 999, emLast = null;
        (s.emRanks || []).forEach(function (r) {
          if (r == null || !isFinite(r)) return;
          emCnt++;
          if (r < emBest) emBest = r;
          emLast = r;
        });
        list.push({ ticker: s.ticker, name: s.name, ranks: src,
          enterN: enterN, cnt: cnt, best: best, last: last, first: first, color: colorOf(s.ticker),
          emCnt: emCnt, emBest: emBest, emLast: emLast });
      }
    });
    /* 排序口径：默认按上榜档数；切到「前N名」时按进前 N 名档数，同档再用最好名次兜底 */
    var sortBy = state.sortBy;
    list.sort(function (a, b) {
      if (sortBy === 'enterN') return (b.enterN - a.enterN) || (a.best - b.best) || (b.cnt - a.cnt);
      return (b.cnt - a.cnt) || (a.best - b.best) || (b.enterN - a.enterN);
    });
    var total = list.length;
    list = list.slice(0, showN);

    var hintEl = $('freqSortHint');
    if (hintEl) hintEl.textContent = sortBy === 'enterN' ? ('按前' + fN + '名') : '按上榜';

    var desc = $('freqDesc');
    if (desc) desc.textContent = '共 ' + total + ' 只 · 排序=' + (sortBy === 'enterN' ? ('进前' + fN + '名的档数') : '上榜档数') +
      ' · 上榜=进前' + stage + ' · 前' + fN + '名=进前' + fN + '的档数（超出前' + stage + '的名次灰显不计） · ' +
      '口径：' + (useEm ? '东财' : '同花顺');
    if (!list.length) { box.innerHTML = '<div class="empty">所选区间没有上榜记录</div>'; return; }

    box.innerHTML = list.map(function (x, idx) {
      var delta = x.first - x.last;   // >0：名次变小＝上升
      var dcls = delta > 0 ? 'freq-up' : delta < 0 ? 'freq-down' : 'freq-flat';
      var dtxt = delta > 0 ? '↑' + delta : delta < 0 ? '↓' + Math.abs(delta) : '—';
      var emTxt = x.emLast == null ? '—' : ('#' + x.emLast);
      /* 第一个统计格跟着「排序口径」走：按上榜时显示上榜档数，按前N名时显示前N名档数，
         这样列表顺序永远能用眼前这个数字解释，不用心算另一个口径 */
      var leadStat = sortBy === 'enterN'
        ? '<span class="freq-stat" title="区间内进入前 ' + fN + ' 名的档数（其中上榜 ' + x.cnt + ' 档）">前' + fN + '名<b>' + x.enterN + '</b></span>'
        : '<span class="freq-stat" title="区间内进入前 ' + stage + ' 名的档数（其中前' + fN + '名 ' + x.enterN + ' 档）">上榜<b>' + x.cnt + '</b></span>';
      return '<div class="freq-row' + (state.focus === x.ticker ? ' focused' : '') + '" data-t="' + esc(x.ticker) + '">' +
        '<span class="freq-idx">' + (idx + 1) + '</span>' +
        '<span class="freq-name-cell"><span class="freq-name" data-code="' + esc(x.ticker) + '" title="点看 K 线">' + esc(x.name || x.ticker) + '</span>' +
          '<i class="freq-delta ' + dcls + '" title="区间内名次变化">' + dtxt + '</i></span>' +
        rankSeq(x.ranks, d.times, n, x.best, fN, stage) +
        leadStat +
        '<span class="freq-stat" title="同花顺热榜 · 区间最好名次 #' + x.best + '">同花顺<b>#' + x.best + '</b></span>' +
        '<span class="freq-stat em-stat" title="东财人气榜 · 最新 #' + (x.emLast == null ? '未上榜' : x.emLast) + (x.emBest === 999 ? '' : ' · 区间最好 #' + x.emBest) + '">东财<b>' + emTxt + '</b></span>' +

        '</div>';
    }).join('');

    if (!box._bound) {
      box._bound = true;
      box.addEventListener('click', function (e) {
        var nm = e.target.closest('.freq-name');
        if (nm) {
          e.stopPropagation();
          var code = nm.getAttribute('data-code') || '';
          var name = nm.textContent || code;
          if (typeof window.openKlineForTrend === 'function') window.openKlineForTrend(code, name);
          return;
        }
        var row = e.target.closest('.freq-row');
        if (row) {
          var t = row.getAttribute('data-t');
          setFocus(t === state.focus ? '' : t);
        }
      });
      // 名次序列：所有行横向滚动联动（滚一行，全跟着走）
      box.addEventListener('scroll', function (e) {
        var src = e.target;
        if (!src.classList || !src.classList.contains('freq-seq')) return;
        if (box._syncScroll) return;
        box._syncScroll = true;
        var sl = src.scrollLeft;
        Array.prototype.forEach.call(box.querySelectorAll('.freq-seq'), function (el) {
          if (el !== src) el.scrollLeft = sl;
        });
        requestAnimationFrame(function () { box._syncScroll = false; });
      }, true);
      // 竖向滚轮转为横向滚动（仅在该行确实溢出时接管）
      box.addEventListener('wheel', function (e) {
        var seq = e.target.closest && e.target.closest('.freq-seq');
        if (!seq || seq.scrollWidth <= seq.clientWidth) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          seq.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }
  }
  var freqCountEl = $('freqCount');
  if (freqCountEl) freqCountEl.addEventListener('change', function () { if (state.data) renderFreqBoard(state.data, state.src === 'em'); });
  var freqRankEl = $('freqRankN');
  var FREQ_N_KEY = 'fuyao_freq_rankn';
  try {
    var savedN = parseInt(localStorage.getItem(FREQ_N_KEY), 10);
    if (isFinite(savedN) && savedN >= 1 && savedN <= 100) {
      freqRankN = savedN;
      if (freqRankEl) freqRankEl.value = savedN;
    }
  } catch (e) {}
  if (freqRankEl) freqRankEl.addEventListener('change', function () {
    var v = parseInt(freqRankEl.value, 10);
    if (!isFinite(v)) v = 10;
    v = Math.max(v, 1);   /* 下限 1（统计「进第 1 名的档数」也成立），上限交给 stage */
    freqRankEl.value = v; freqRankN = v;
    try { localStorage.setItem(FREQ_N_KEY, String(v)); } catch (e) {}
    if (state.data) renderFreqBoard(state.data, state.src === 'em');
  });
  /* 排序口径：点「上榜排行」在 按上榜档数 ↔ 按进前N名档数 之间切换，选择记在本地 */
  var FREQ_SORT_KEY = 'fuyao_freq_sort';
  try {
    var savedSort = localStorage.getItem(FREQ_SORT_KEY);
    if (savedSort === 'enterN' || savedSort === 'cnt') state.sortBy = savedSort;
  } catch (e) {}
  var freqSortTitle = $('freqSortTitle');
  var freqSortHintEl0 = $('freqSortHint');
  if (freqSortHintEl0) freqSortHintEl0.textContent = state.sortBy === 'enterN' ? ('按前' + freqRankN + '名') : '按上榜';
  if (freqSortTitle) freqSortTitle.addEventListener('click', function () {
    state.sortBy = state.sortBy === 'enterN' ? 'cnt' : 'enterN';
    try { localStorage.setItem(FREQ_SORT_KEY, state.sortBy); } catch (e) {}
    if (state.data) renderFreqBoard(state.data, state.src === 'em');
  });
  /* 「全部」：条数直接给到足够大，渲染时按实际上榜数截断 */
  var countAllBtn = $('countAllBtn');
  if (countAllBtn) countAllBtn.addEventListener('click', function () {
    var el = $('freqCount');
    if (el) { el.value = 99999; }
    if (state.data) renderFreqBoard(state.data, state.src === 'em');
  });
  var topAllBtn = $('topAllBtn');
  if (topAllBtn) topAllBtn.addEventListener('click', function () {
    /* 名次的上限是数据源本身（人气榜只给前 100），这里直接给满 */
    var el = $('customTopInput');
    if (el) { el.value = 100; }
    applyCustomTop();
  });

  /* ---------------- 交互 ---------------- */

  /* 聚焦单只：点行高亮该股，再点一次恢复全部 */
  function setFocus(ticker) {
    state.focus = ticker || '';
    if (state.data) render();
  }

  /* 自定义「显示前 N 名」：点按钮展开输入框（5–100），确定后重新拉数据 */
  function isCustomTop() { return state.top !== 20 && state.top !== 30; }

  function updateTopUI() {
    var custom = customOpen || isCustomTop();
    var topSeg = $('topSeg');
    if (topSeg) Array.prototype.forEach.call(topSeg.querySelectorAll('button'), function (b) {
      if (b.dataset.top === 'custom') {
        b.classList.toggle('on', custom);
        b.textContent = isCustomTop() ? '前 ' + state.top + ' 名' : '自定义';
      } else {
        b.classList.toggle('on', !custom && Number(b.dataset.top) === state.top);
      }
    });
    $('customTop').style.display = 'flex';  /* 输入框常驻，少一次点击 */
    $('customTopInput').value = state.top;
  }

  function applyCustomTop() {
    var raw = $('customTopInput').value.trim();
    if (!raw) { $('customTopInput').value = state.top; return; }
    var v = Number(raw);
    if (!isFinite(v)) { $('customTopInput').value = state.top; return; }
    v = Math.min(Math.max(Math.round(v), 5), 100);
    state.top = v;
    customOpen = isCustomTop();
    $('customTopInput').value = v;
    state.hidden.clear();
    updateTopUI();
    syncUrl();
    loadTrend();
  }

  var topSegBar = $('topSeg');
  if (topSegBar) topSegBar.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-top]');
    if (!b) return;
    if (b.dataset.top === 'custom') {
      customOpen = true;
      updateTopUI();
      var inp = $('customTopInput');
      try { inp.focus(); inp.select(); } catch (err) {}
      return;
    }
    customOpen = false;
    state.top = Number(b.dataset.top);
    state.hidden.clear();
    updateTopUI();
    syncUrl();
    loadTrend();
  });

  // 「确定」按钮已移除：输入框回车即生效；保留判空兼容旧缓存页面
  var _goBtn = $('customTopGo');
  if (_goBtn) _goBtn.addEventListener('click', applyCustomTop);
  $('customTopInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); applyCustomTop(); }
  });

  /* 名次口径切换：同花顺 / 东财（两套榜单各画各的线，缺档就是断线，不互相填补） */
  function updateSrcUI() {
    var seg = $('srcSeg');
    if (!seg) return;
    Array.prototype.forEach.call(seg.querySelectorAll('button[data-src]'), function (b) {
      b.classList.toggle('on', b.dataset.src === state.src);
    });
  }
  (function () {
    var seg = $('srcSeg');
    if (!seg) return;
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-src]');
      if (!b || b.dataset.src === state.src) return;
      state.src = b.dataset.src;
      state.focus = '';
      state.hidden.clear();
      updateSrcUI();
      try { localStorage.setItem('fuyao_trend_src', state.src); } catch (err) {}
      if (state.data) render(); else loadTrend();
    });
    try {
      var saved = localStorage.getItem('fuyao_trend_src');
      if (saved === 'em' || saved === 'ths') state.src = saved;
    } catch (err) {}
    updateSrcUI();
  })();

  function updateRangeUI() {
    Array.prototype.forEach.call($('rangeSeg').querySelectorAll('button'), function (b) {
      var on = (state.rangeMode === 'quick' && Number(b.dataset.hours) === state.hours) ||
               (state.rangeMode === 'all' && b.dataset.hours === 'all') ||
               (state.rangeMode === 'custom' && b.dataset.hours === undefined);
      b.classList.toggle('on', !!on);
    });
    if (state.rangeMode === 'custom') {
      function p2(n) { return String(n).padStart(2, '0'); }
      if (state.from) {
        $('rangeFrom').value = tsToLocalInput(state.from, true);
      }
      if (state.to) {
        $('rangeTo').value = tsToLocalInput(state.to, true);
      }
    }
  }

  $('rangeSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-hours]');
    if (!b) return;
    if (b.dataset.hours === 'all') {
      state.rangeMode = 'all';
    } else {
      state.rangeMode = 'quick';
      state.hours = Number(b.dataset.hours);
    }
    state.hidden.clear();
    updateRangeUI();
    syncUrl();
    loadTrend();
  });

  $('rangeApply').addEventListener('click', function () {
    var from = dtVal('rangeFrom'), to = dtVal('rangeTo');
    if (from == null || to == null) {
      $('rangeFrom').style.borderColor = 'rgba(255,82,82,.7)';
      $('rangeTo').style.borderColor = 'rgba(255,82,82,.7)';
      setTimeout(function () {
        $('rangeFrom').style.borderColor = ''; $('rangeTo').style.borderColor = '';
      }, 1200);
      return;
    }
    if (to <= from) {
      $('rangeTo').style.borderColor = 'rgba(255,82,82,.7)';
      setTimeout(function () { $('rangeTo').style.borderColor = ''; }, 1200);
      return;
    }
    state.rangeMode = 'custom';
    state.from = from; state.to = to;
    state.hidden.clear();
    updateRangeUI();
    syncUrl();
    loadTrend();
  });

  $('rangeReset').addEventListener('click', function () {
    state.rangeMode = 'quick'; state.hours = 24;
    state.from = 0; state.to = 0;
    $('rangeFrom').value = ''; $('rangeTo').value = '';
    fillDefaultRange();
    state.hidden.clear();
    updateRangeUI();
    syncUrl();
    loadTrend();
  });

  /* 股票搜索：代码 / 名称 / 拼音首字母 / 全拼，选中后滚动定位并高亮 */
  function currentRankOf(s) {
    var rs = s.ranks || s.emRanks || [];
    for (var i = rs.length - 1; i >= 0; i--) if (rs[i] != null) return rs[i];
    return null;
  }

  /* 搜索命中后跳到该股所在行：若它不在当前显示条数内，先把条数放开到全量再定位 */
  function locateStock(ticker) {
    setFocus(ticker);                       // 重渲染并给目标行加 focused 高亮
    var row = document.querySelector('.freq-row[data-t="' + ticker + '"]');
    if (!row) {
      var fc = $('freqCount');
      var total = (state.data && state.data.series) ? state.data.series.length : 0;
      if (fc && total > (parseInt(fc.value, 10) || 0)) {
        fc.value = total;
        if (state.data) renderFreqBoard(state.data, state.src === 'em');
        row = document.querySelector('.freq-row[data-t="' + ticker + '"]');
      }
    }
    if (!row) return;
    /* 用瞬时滚动：smooth 在部分环境（无动画帧/省电模式）根本不执行，会变成「点了没反应」 */
    try { row.scrollIntoView({ block: 'center' }); }
    catch (e) { try { row.scrollIntoView(); } catch (e2) {} }
    if (window.FuyaoStockSearch) FuyaoStockSearch.flash(row, 1800);
  }

  if (window.FuyaoStockSearch && $('stockSearch')) {
    FuyaoStockSearch.mount($('stockSearch'), {
      placeholder: '搜代码 / 名称 / 首字母',
      getList: function () {
        var arr = (state.data && state.data.series) || [];
        var out = [];
        for (var i = 0; i < arr.length; i++) {
          var s = arr[i];
          out.push({ name: s.name, ticker: s.ticker, rank: currentRankOf(s) });
        }
        return out;
      },
      onPick: function (item) { locateStock(item.ticker); }
    });
  }

  $('refreshBtn').addEventListener('click', loadTrend);

  function syncUrl() {
    var q = '?top=' + state.top;
    if (state.rangeMode === 'custom') q += '&from=' + state.from + '&to=' + state.to;
    else if (state.rangeMode === 'all') q += '&hours=all';
    else q += '&hours=' + state.hours;
    history.replaceState(null, '', '/trend' + q);
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (state.data) render(); }, 200);
  });

  function fillDefaultRange() {
    var d = new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    var day = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    if ($('rangeFrom') && !$('rangeFrom').value) $('rangeFrom').value = day + 'T00:00';
    if ($('rangeTo') && !$('rangeTo').value) $('rangeTo').value = day + 'T23:59';
  }

  // 按钮状态与 URL 对齐
  customOpen = isCustomTop();
  updateTopUI();
  updateRangeUI();
  fillDefaultRange();

  loadTrend();
  setInterval(loadTrend, 5 * 60 * 1000);
})();
