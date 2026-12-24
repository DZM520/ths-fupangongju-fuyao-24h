/* 手机端高频上榜：复用 24h 本机记录，同文档内切视图。
   - 数据和电脑端高频页同口径：上榜=进前 20 名，前 N 名次数另计，支持同花顺/东财两套名次。
   - 支持近1/2/3/5/7天、全部、自定义起止时间；搜索定位、前 N 名次数、显示前 N 只/全部。
   - 不加载新页面、不重建 DOM、不做过渡动画；同一区间数据缓存，切换口径/排序即时重排。
   - 背景和主题变量沿用 24h 页 body，设置里换壁纸/明暗后自动同步。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var page = $('mfPage');
  if (!page) return;

  var STAGE = 20;          /* 与电脑端高频页默认「前 20 名」一致 */
  var DEFAULT_RANK_N = 10; /* 与电脑端默认「前 10 名次数」一致 */
  var DEFAULT_SHOW = 20;
  var MAX_SLOTS = 600;
  var SRC_KEY = 'fuyao_trend_src';
  var SORT_KEY = 'fuyao_freq_sort';
  var RANK_N_KEY = 'fuyao_freq_rankn';
  var SHOW_KEY = 'fuyao_mobile_freq_show';

  var state = {
    src: 'ths',
    rangeMode: 'quick', /* quick | all | custom */
    hours: 24,
    from: 0,
    to: 0,
    customOpen: false,
    sortBy: 'cnt',
    rankN: DEFAULT_RANK_N,
    showN: DEFAULT_SHOW,
    showAll: false,
    focus: '',
    data: null,
    total: 0,
    boardTotal: 0,
    view: []
  };
  var cache = Object.create(null);
  var loadingKey = '';
  var savedScroll = 0;
  var invalidTimer = null;

  try {
    var savedSrc = localStorage.getItem(SRC_KEY);
    if (savedSrc === 'em' || savedSrc === 'ths') state.src = savedSrc;
    var savedSort = localStorage.getItem(SORT_KEY);
    if (savedSort === 'enterN' || savedSort === 'cnt') state.sortBy = savedSort;
    var savedN = parseInt(localStorage.getItem(RANK_N_KEY), 10);
    if (isFinite(savedN) && savedN >= 1) state.rankN = Math.min(savedN, STAGE);
    var savedShow = parseInt(localStorage.getItem(SHOW_KEY), 10);
    if (isFinite(savedShow) && savedShow >= 1) state.showN = Math.min(savedShow, 99999);
  } catch (e) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function p2(n) { return String(n).padStart(2, '0'); }
  function fullCode(raw) {
    var s = String(raw || '').trim().toUpperCase();
    if (/^[0-9]{6}\.(SH|SZ|BJ)$/.test(s)) return s;
    var c = s.split('.')[0].replace(/\D/g, '');
    if (c.length !== 6) return '';
    if (/^(92|8|4)/.test(c)) return c + '.BJ';
    if (/^(6|9)/.test(c)) return c + '.SH';
    return c + '.SZ';
  }
  function shortAt(t) {
    var s = String((t && (t.at || t.id)) || '');
    return s.length >= 16 ? s.slice(5, 16) : s;
  }
  function effectiveN() { return Math.min(Math.max(state.rankN || 1, 1), STAGE); }
  function rangeKey() {
    if (state.rangeMode === 'custom') return 'c:' + state.from + '-' + state.to;
    if (state.rangeMode === 'all') return 'all';
    return 'q:' + state.hours;
  }
  function rangeName() {
    if (state.rangeMode === 'custom') return '自定义';
    if (state.rangeMode === 'all') return '全部';
    var map = { 24: '近1天', 48: '近2天', 72: '近3天', 120: '近5天', 168: '近7天' };
    return map[state.hours] || '近1天';
  }
  function tsToLocalInput(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function localInputToTs(v, isTo) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(String(v || '').trim());
    if (!m) return null;
    var hh = m[4] != null ? +m[4] : (isTo ? 23 : 0);
    var mm = m[5] != null ? +m[5] : (isTo ? 59 : 0);
    var t = new Date(+m[1], +m[2] - 1, +m[3], hh, mm, isTo ? 59 : 0, isTo ? 999 : 0).getTime();
    return isFinite(t) ? t : null;
  }
  function fillDefaultRange(force) {
    var fromEl = $('mfFrom'), toEl = $('mfTo');
    if (!fromEl || !toEl) return;
    if (!force && fromEl.value && toEl.value) return;
    var now = new Date();
    var day = now.getFullYear() + '-' + p2(now.getMonth() + 1) + '-' + p2(now.getDate());
    fromEl.value = day + 'T00:00';
    toEl.value = day + 'T23:59';
  }
  function markInvalid(els) {
    var all = [$('mfFrom'), $('mfTo')];
    all.forEach(function (el) { if (el) el.classList.remove('invalid'); });
    if (!els || !els.length) return;
    els.forEach(function (el) { if (el) el.classList.add('invalid'); });
    clearTimeout(invalidTimer);
    invalidTimer = setTimeout(function () {
      all.forEach(function (el) { if (el) el.classList.remove('invalid'); });
    }, 1200);
  }

  /* 紧凑区间数据 [ticker,name,rank,emRank,chg] → 每只股票一条名次数组 */
  function compactSeries(d) {
    var times = d.times || [], rows = d.rows || [], n = times.length;
    if (n < 2) return { ok: true, times: times, series: [], truncated: !!d.truncated };
    var map = new Map();
    for (var i = 0; i < n; i++) {
      var list = rows[i] || [];
      for (var k = 0; k < list.length; k++) {
        var row = list[k];
        if (!row || !row[0]) continue;
        var rank = row[2] == null || row[2] === '' ? NaN : Number(row[2]);
        var emRank = row[3] == null || row[3] === '' ? NaN : Number(row[3]);
        if (!isFinite(rank) && !isFinite(emRank)) continue;
        var ticker = String(row[0]);
        var s = map.get(ticker);
        if (!s) {
          s = { ticker: ticker, name: row[1] || ticker, ranks: new Array(n).fill(null), emRanks: new Array(n).fill(null) };
          map.set(ticker, s);
        }
        s.name = row[1] || s.name;
        if (isFinite(rank)) s.ranks[i] = rank;
        if (isFinite(emRank)) s.emRanks[i] = emRank;
      }
    }
    return { ok: true, times: times, series: Array.from(map.values()), truncated: !!d.truncated };
  }

  function computeBoard() {
    var d = state.data;
    if (!d || !d.series || !d.series.length || !d.times || d.times.length < 2) return { list: [], total: 0 };
    var n = d.times.length;
    var useEm = state.src === 'em';
    var fN = effectiveN();
    var list = [];
    d.series.forEach(function (s) {
      var src = useEm ? (s.emRanks || []) : (s.ranks || []);
      var cnt = 0, best = 999, last = 999, first = 999;
      for (var i = 0; i < n; i++) {
        var r = src[i];
        if (r == null || !isFinite(r)) continue;
        if (r > STAGE) continue;
        if (cnt === 0) first = r;
        cnt++;
        if (r < best) best = r;
        last = r;
      }
      if (cnt > 0) {
        var enterN = 0;
        for (var j = 0; j < n; j++) {
          var rr = src[j];
          if (rr != null && isFinite(rr) && rr <= fN) enterN++;
        }
        var emCnt = 0, emBest = 999, emLast = null;
        (s.emRanks || []).forEach(function (r) {
          if (r == null || !isFinite(r)) return;
          emCnt++;
          if (r < emBest) emBest = r;
          emLast = r;
        });
        list.push({
          ticker: s.ticker, name: s.name, ranks: src,
          enterN: enterN, cnt: cnt, best: best, last: last, first: first,
          emCnt: emCnt, emBest: emBest, emLast: emLast
        });
      }
    });
    /* 排序和电脑端一致：默认按上榜档数，切到前 N 名时按进前 N 名档数 */
    list.sort(function (a, b) {
      if (state.sortBy === 'enterN') return (b.enterN - a.enterN) || (a.best - b.best) || (b.cnt - a.cnt);
      return (b.cnt - a.cnt) || (a.best - b.best) || (b.enterN - a.enterN);
    });
    return { list: list, total: list.length };
  }

  function updateControls() {
    var srcBar = $('mfSrcSeg');
    if (srcBar) Array.prototype.forEach.call(srcBar.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.dataset.src === state.src);
    });
    var rangeBar = $('mfRangeSeg');
    if (rangeBar) Array.prototype.forEach.call(rangeBar.querySelectorAll('button'), function (b) {
      var on = false;
      var r = b.dataset.range;
      if (r === 'custom') on = state.rangeMode === 'custom' || state.customOpen;
      else if (state.customOpen) on = false;
      else if (r === 'all') on = state.rangeMode === 'all';
      else if (r === 'quick') on = state.rangeMode === 'quick' && Number(b.dataset.hours) === state.hours;
      b.classList.toggle('on', !!on);
    });
    var customBox = $('mfCustomRange');
    if (customBox) customBox.classList.toggle('open', !!(state.customOpen || state.rangeMode === 'custom'));
    var sortBtn = $('mfSortBtn');
    if (sortBtn) sortBtn.textContent = state.sortBy === 'enterN' ? ('按前' + effectiveN() + '名') : '按上榜';
    var rankIn = $('mfRankN');
    if (rankIn && document.activeElement !== rankIn) rankIn.value = state.rankN;
    var showIn = $('mfShowN');
    if (showIn && document.activeElement !== showIn) {
      showIn.value = state.showAll ? (state.boardTotal || state.showN) : state.showN;
    }
    var note = $('mfNote');
    if (note) {
      var txt = '上榜=进前' + STAGE + '名 · 前' + effectiveN() + '名次数另计';
      note.textContent = txt;
      note.title = txt;
    }
  }

  function updateMeta(total, slots) {
    var meta = $('mfMeta');
    if (!meta) return;
    if (!total) { meta.textContent = '暂无上榜数据'; return; }
    meta.textContent = '共' + total + '只 · ' + rangeName() + ' · ' + slots + '档 · ' + (state.src === 'em' ? '东财' : '同花顺');
  }

  function skeleton() {
    var box = $('mfList');
    if (!box) return;
    box.innerHTML = '<div class="mf-sk"><i></i><i></i><i></i></div>'.repeat(5);
  }

  function render() {
    var box = $('mfList');
    if (!box) return;
    var d = state.data;
    if (!d) return;
    state.view = [];
    if (!d.times || d.times.length < 2 || !d.series || !d.series.length) {
      box.innerHTML = '<div class="mf-empty">至少需要 2 档记录才能统计高频上榜</div>';
      state.total = 0;
      state.boardTotal = 0;
      updateMeta(0, d.times ? d.times.length : 0);
      return;
    }
    var board = computeBoard();
    state.total = board.total;
    state.boardTotal = board.total;
    var n = d.times.length;
    var fN = effectiveN();
    var showN = Math.max(1, state.showN);
    var show = state.showAll ? board.list : board.list.slice(0, showN);
    state.view = show.map(function (x) { return { ticker: x.ticker, name: x.name }; });
    var html = '';
    var bestLabel = state.src === 'em' ? '东财最好' : '同花顺最好';
    for (var idx = 0; idx < show.length; idx++) {
      var x = show[idx];
      var delta = x.first - x.last;
      var dcls = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
      var dtxt = delta > 0 ? '↑' + delta : delta < 0 ? '↓' + Math.abs(delta) : '—';
      var leadLabel = state.sortBy === 'enterN' ? ('前' + fN + '名') : '上榜';
      var leadVal = state.sortBy === 'enterN' ? x.enterN : x.cnt;
      var otherStat = state.sortBy === 'enterN'
        ? '<span>上榜<b>' + x.cnt + '</b>档</span>'
        : '<span>前' + fN + '名<b>' + x.enterN + '</b>档</span>';
      var seq = '';
      for (var i = 0; i < n; i++) {
        var r = x.ranks[i];
        var at = shortAt(d.times[i]);
        if (r == null || !isFinite(r)) {
          seq += '<i class="mf-rk empty" title="' + esc(at) + ' · 未上榜">·</i>';
          continue;
        }
        var cls = 'mf-rk' + (r <= fN ? ' hot' : '') + (r === x.best ? ' best' : '') + (r > STAGE ? ' over' : '');
        seq += '<i class="' + cls + '" title="' + esc(at) + ' · 第' + r + '名' + (r > STAGE ? '（未进前' + STAGE + '）' : '') + '">' + r + '</i>';
      }
      html += '<div class="mf-item' + (state.focus === x.ticker ? ' focused' : '') + '" data-t="' + esc(x.ticker) + '">' +
        '<span class="mf-ix">' + (idx + 1) + '</span>' +
        '<div class="mf-main">' +
          '<span class="mf-name" data-code="' + esc(x.ticker) + '" data-name="' + esc(x.name || x.ticker) + '">' + esc(x.name || x.ticker) + '</span>' +
          '<i class="mf-delta ' + dcls + '" title="区间内名次变化">' + dtxt + '</i>' +
          '<span class="mf-lead">' + leadLabel + '<b>' + leadVal + '</b></span>' +
        '</div>' +
        '<div class="mf-seq">' + seq + '</div>' +
        '<div class="mf-stats">' +
          otherStat +
          '<span>' + bestLabel + '<b>#' + x.best + '</b></span>' +
          '<span class="em">东财最新<b>' + (x.emLast == null ? '—' : '#' + x.emLast) + '</b></span>' +
          '<span>区间<b>' + n + '</b>档</span>' +
        '</div>' +
        '</div>';
    }
    if (!show.length) html = '<div class="mf-empty">所选区间没有进入前' + STAGE + '名的股票</div>';
    else if (board.total > showN && !state.showAll) {
      html += '<button type="button" class="mf-more" id="mfMoreBtn">显示全部 ' + board.total + ' 只</button>';
    }
    box.innerHTML = html;
    var showIn = $('mfShowN');
    if (showIn) showIn.value = state.showAll ? board.total : state.showN;
    /* 区间较长时默认把横向名次滑到最右，先看到最近一档 */
    var seqs = box.querySelectorAll('.mf-seq');
    for (var si = 0; si < seqs.length; si++) {
      if (seqs[si].scrollWidth > seqs[si].clientWidth + 1) seqs[si].scrollLeft = seqs[si].scrollWidth;
    }
    updateMeta(board.total, n);
  }

  function load(force) {
    var key = rangeKey();
    if (!force && cache[key]) {
      state.data = cache[key];
      render();
      return Promise.resolve();
    }
    loadingKey = key;
    skeleton();
    var meta0 = $('mfMeta');
    if (meta0) meta0.textContent = '统计中…';
    var q = '/api/records/range?limit=' + MAX_SLOTS;
    if (state.rangeMode === 'custom') {
      q += '&from=' + Math.round(state.from) + '&to=' + Math.round(state.to);
    } else if (state.rangeMode !== 'all') {
      var now = Date.now();
      q += '&from=' + Math.round(now - state.hours * 3600 * 1000) + '&to=' + Math.round(now);
    }
    return fetch(q, { cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return { ok: false }; });
    }).then(function (d) {
      if (loadingKey !== key) return;
      loadingKey = '';
      if (!d || !d.ok || !Array.isArray(d.times) || !Array.isArray(d.rows)) {
        $('mfList').innerHTML = '<div class="mf-empty">高频数据加载失败，点「刷新」重试</div>';
        updateMeta(0, 0);
        return;
      }
      var series = compactSeries(d);
      cache[key] = series;
      if (rangeKey() === key) {
        state.data = series;
        render();
      }
    }).catch(function () {
      if (loadingKey !== key) return;
      loadingKey = '';
      $('mfList').innerHTML = '<div class="mf-empty">高频数据加载失败，点「刷新」重试</div>';
      updateMeta(0, 0);
    });
  }

  function openKlineForMf(code, name) {
    if (!window.FuyaoKline) return;
    var full = fullCode(code) || String(code || '');
    var list = state.view.map(function (x) {
      var c = fullCode(x.ticker);
      return c ? { code: c, name: x.name || c } : null;
    }).filter(Boolean);
    var opt = {};
    if (list.length > 1) opt.rank = { list: list };
    var times = state.data && state.data.times;
    if (times && times.length) {
      var m = String(times[times.length - 1].id || '').match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) opt.date = m[1];
    }
    window.FuyaoKline.open(full, name || full, (opt.rank || opt.date) ? opt : null);
  }

  function currentRankOf(s) {
    var arr = state.src === 'em' ? (s.emRanks || []) : (s.ranks || []);
    for (var i = arr.length - 1; i >= 0; i--) if (arr[i] != null && isFinite(arr[i])) return arr[i];
    return null;
  }

  function locateStock(ticker) {
    if (!ticker) return;
    state.focus = ticker;
    if (state.data) {
      var board = computeBoard();
      var idx = -1;
      for (var i = 0; i < board.list.length; i++) {
        if (board.list[i].ticker === ticker) { idx = i; break; }
      }
      if (idx >= 0) {
        var shown = state.showAll ? board.list.length : Math.min(Math.max(state.showN, 1), board.list.length);
        if (idx >= shown) state.showAll = true;
      }
      render();
    }
    var row = boxRow(ticker);
    if (!row) return;
    try { row.scrollIntoView({ block: 'center' }); } catch (e) { try { row.scrollIntoView(); } catch (e2) {} }
    if (window.FuyaoStockSearch && typeof window.FuyaoStockSearch.flash === 'function') {
      window.FuyaoStockSearch.flash(row, 1800);
    }
  }
  function boxRow(ticker) {
    var rows = document.querySelectorAll('#mfList .mf-item');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-t') === String(ticker)) return rows[i];
    }
    return null;
  }

  function open() {
    if (document.body.classList.contains('mf-open')) return;
    savedScroll = window.scrollY || document.documentElement.scrollTop || 0;
    document.body.classList.add('mf-open');
    page.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
    updateControls();
    if (state.data) render();
    else load(false);
  }
  function close() {
    if (!document.body.classList.contains('mf-open')) return;
    document.body.classList.remove('mf-open');
    page.setAttribute('aria-hidden', 'true');
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
    window.scrollTo(0, savedScroll || 0);
  }

  var entry = $('mfBtn');
  if (entry) entry.addEventListener('click', open);
  var back = $('mfBack');
  if (back) back.addEventListener('click', close);
  var refresh = $('mfRefresh');
  if (refresh) refresh.addEventListener('click', function () {
    cache = Object.create(null);
    state.focus = '';
    load(true);
  });

  var srcBar = $('mfSrcSeg');
  if (srcBar) srcBar.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-src]') : null;
    if (!b || b.dataset.src === state.src) return;
    state.src = b.dataset.src;
    state.showAll = false;
    try { localStorage.setItem(SRC_KEY, state.src); } catch (err) {}
    updateControls();
    if (state.data) render();
  });

  var rangeBar = $('mfRangeSeg');
  if (rangeBar) rangeBar.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-range]') : null;
    if (!b) return;
    var r = b.dataset.range;
    var wasCustomOpen = state.customOpen;
    if (r === 'custom') {
      state.customOpen = true;
      fillDefaultRange(false);
      updateControls();
      return;
    }
    state.customOpen = false;
    if (r === 'all') {
      if (state.rangeMode === 'all' && !wasCustomOpen) { updateControls(); return; }
      state.rangeMode = 'all';
    } else if (r === 'quick') {
      var h = Number(b.dataset.hours);
      if (!h) return;
      if (state.rangeMode === 'quick' && state.hours === h && !wasCustomOpen) { updateControls(); return; }
      state.rangeMode = 'quick';
      state.hours = h;
    } else {
      return;
    }
    state.showAll = false;
    state.focus = '';
    updateControls();
    var key = rangeKey();
    if (cache[key]) { state.data = cache[key]; render(); }
    else { state.data = null; load(false); }
  });

  var applyBtn = $('mfApply');
  if (applyBtn) applyBtn.addEventListener('click', function () {
    var fromEl = $('mfFrom'), toEl = $('mfTo');
    if (!fromEl || !toEl) return;
    var from = localInputToTs(fromEl.value, false);
    var to = localInputToTs(toEl.value, true);
    if (from == null || to == null) { markInvalid([fromEl, toEl]); return; }
    if (to <= from) { markInvalid([toEl]); return; }
    markInvalid([]);
    state.rangeMode = 'custom';
    state.from = from;
    state.to = to;
    state.customOpen = true;
    state.showAll = false;
    state.focus = '';
    updateControls();
    var key = rangeKey();
    if (cache[key]) { state.data = cache[key]; render(); }
    else { state.data = null; load(false); }
  });

  var resetBtn = $('mfReset');
  if (resetBtn) resetBtn.addEventListener('click', function () {
    state.rangeMode = 'quick';
    state.hours = 24;
    state.from = 0;
    state.to = 0;
    state.customOpen = false;
    state.showAll = false;
    state.focus = '';
    var fromEl = $('mfFrom'), toEl = $('mfTo');
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    fillDefaultRange(true);
    updateControls();
    var key = rangeKey();
    if (cache[key]) { state.data = cache[key]; render(); }
    else { state.data = null; load(false); }
  });

  var sortBtn = $('mfSortBtn');
  if (sortBtn) sortBtn.addEventListener('click', function () {
    state.sortBy = state.sortBy === 'enterN' ? 'cnt' : 'enterN';
    try { localStorage.setItem(SORT_KEY, state.sortBy); } catch (err) {}
    updateControls();
    if (state.data) render();
  });

  var rankIn = $('mfRankN');
  function applyRankN() {
    if (!rankIn) return;
    var v = parseInt(rankIn.value, 10);
    if (!isFinite(v)) v = DEFAULT_RANK_N;
    v = Math.min(Math.max(v, 1), STAGE);
    state.rankN = v;
    rankIn.value = v;
    try { localStorage.setItem(RANK_N_KEY, String(v)); } catch (err) {}
    if (state.data) render();
    updateControls();
  }
  if (rankIn) {
    rankIn.addEventListener('change', applyRankN);
    rankIn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); rankIn.blur(); applyRankN(); }
    });
  }

  var showIn = $('mfShowN');
  function applyShowN() {
    if (!showIn) return;
    var v = parseInt(showIn.value, 10);
    if (!isFinite(v) || v < 1) v = DEFAULT_SHOW;
    v = Math.min(v, 99999);
    state.showN = v;
    state.showAll = false;
    showIn.value = v;
    try { localStorage.setItem(SHOW_KEY, String(v)); } catch (err) {}
    if (state.data) render();
    updateControls();
  }
  if (showIn) {
    showIn.addEventListener('change', applyShowN);
    showIn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); showIn.blur(); applyShowN(); }
    });
  }

  var showAllBtn = $('mfShowAllBtn');
  if (showAllBtn) showAllBtn.addEventListener('click', function () {
    state.showAll = true;
    if (state.data) render();
    else updateControls();
    var el = $('mfShowN');
    if (el && state.boardTotal) el.value = state.boardTotal;
  });

  var searchInput = $('mfSearch');
  if (searchInput) searchInput.addEventListener('input', function () {
    if (searchInput.value.trim() === '' && state.focus) {
      state.focus = '';
      if (state.data) render();
    }
  });
  if (window.FuyaoStockSearch && searchInput) {
    try {
      window.FuyaoStockSearch.mount(searchInput, {
        placeholder: '搜代码 / 名称 / 首字母',
        getList: function () {
          var arr = (state.data && state.data.series) || [];
          return arr.map(function (s) {
            return { name: s.name || s.ticker, ticker: s.ticker, rank: currentRankOf(s) };
          });
        },
        onPick: function (item) {
          if (item && item.ticker) locateStock(item.ticker);
        }
      });
    } catch (e) {}
  }

  var listBox = $('mfList');
  if (listBox) listBox.addEventListener('click', function (e) {
    var more = e.target.closest ? e.target.closest('#mfMoreBtn') : null;
    if (more) {
      state.showAll = true;
      render();
      return;
    }
    var nm = e.target.closest ? e.target.closest('.mf-name') : null;
    if (!nm) return;
    e.stopPropagation();
    openKlineForMf(nm.dataset.code || '', nm.dataset.name || nm.textContent || '');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('mf-open')) close();
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(max-width:640px)');
    var onMq = function () { if (!mq.matches && document.body.classList.contains('mf-open')) close(); };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
  }

  fillDefaultRange(false);
  updateControls();

  /* 首屏空闲后预热默认区间，点「高频」直接出结果；不和 24h 首屏抢资源 */
  function warm() {
    if (!state.data && !loadingKey && window.matchMedia && window.matchMedia('(max-width:640px)').matches) {
      load(false);
    }
  }
  if (document.readyState === 'complete') setTimeout(warm, 2000);
  else window.addEventListener('load', function () { setTimeout(warm, 2000); });

  window.FuyaoMobileFreq = { open: open, close: close };
})();