/* 手机端高频上榜：复用 24h 本机记录，同文档内切视图。
   - 数据和电脑端高频页同口径：上榜=进前 20 名，前 10 名次数另计，支持同花顺/东财两套名次。
   - 不加载新页面、不重建 DOM、不做过渡动画；同一区间数据缓存，切换口径/排序即时重排。
   - 背景和主题变量沿用 24h 页 body，设置里换壁纸/明暗后自动同步。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var page = $('mfPage');
  if (!page) return;

  var STAGE = 20;          /* 与电脑端高频页默认「前 20 名」一致 */
  var FN = 10;             /* 与电脑端默认「前 10 名次数」一致 */
  var DEFAULT_SHOW = 20;
  var MAX_SLOTS = 600;
  var SRC_KEY = 'fuyao_trend_src';
  var SORT_KEY = 'fuyao_freq_sort';

  var state = {
    src: 'ths', hours: 24, sortBy: 'cnt', showAll: false,
    data: null, total: 0, view: []
  };
  var cache = Object.create(null);
  var loadingKey = '';
  var savedScroll = 0;

  try {
    var savedSrc = localStorage.getItem(SRC_KEY);
    if (savedSrc === 'em' || savedSrc === 'ths') state.src = savedSrc;
    var savedSort = localStorage.getItem(SORT_KEY);
    if (savedSort === 'enterN' || savedSort === 'cnt') state.sortBy = savedSort;
  } catch (e) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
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
  function rangeKey() { return String(state.hours); }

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
          if (rr != null && isFinite(rr) && rr <= FN) enterN++;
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
    var srcBar = $('mfSrcSeg'), rangeBar = $('mfRangeSeg'), sortBtn = $('mfSortBtn');
    if (srcBar) Array.prototype.forEach.call(srcBar.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.dataset.src === state.src);
    });
    if (rangeBar) Array.prototype.forEach.call(rangeBar.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', Number(b.dataset.hours) === state.hours);
    });
    if (sortBtn) sortBtn.textContent = state.sortBy === 'enterN' ? ('按前' + FN + '名') : '按上榜';
    var note = $('mfNote');
    if (note) note.textContent = '上榜=进前' + STAGE + '名 · 前' + FN + '名次数另计';
  }

  function updateMeta(total, slots) {
    var meta = $('mfMeta');
    if (!meta) return;
    if (!total) { meta.textContent = '暂无上榜数据'; return; }
    var rangeName = state.hours === 24 ? '近1天' : state.hours === 72 ? '近3天' : '近7天';
    meta.textContent = '共' + total + '只 · ' + rangeName + ' · ' + slots + '档 · ' + (state.src === 'em' ? '东财' : '同花顺');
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
      updateMeta(0, d.times ? d.times.length : 0);
      return;
    }
    var board = computeBoard();
    state.total = board.total;
    var n = d.times.length;
    var show = state.showAll ? board.list : board.list.slice(0, DEFAULT_SHOW);
    state.view = show.map(function (x) { return { ticker: x.ticker, name: x.name }; });
    var html = '';
    for (var idx = 0; idx < show.length; idx++) {
      var x = show[idx];
      var delta = x.first - x.last;
      var dcls = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
      var dtxt = delta > 0 ? '↑' + delta : delta < 0 ? '↓' + Math.abs(delta) : '—';
      var seq = '';
      for (var i = 0; i < n; i++) {
        var r = x.ranks[i];
        var at = shortAt(d.times[i]);
        if (r == null || !isFinite(r)) {
          seq += '<i class="mf-rk empty" title="' + esc(at) + ' · 未上榜">·</i>';
          continue;
        }
        var cls = 'mf-rk' + (r <= FN ? ' hot' : '') + (r === x.best ? ' best' : '') + (r > STAGE ? ' over' : '');
        seq += '<i class="' + cls + '" title="' + esc(at) + ' · 第' + r + '名">' + r + '</i>';
      }
      html += '<div class="mf-item">' +
        '<span class="mf-ix">' + (idx + 1) + '</span>' +
        '<div class="mf-main">' +
          '<span class="mf-name" data-code="' + esc(x.ticker) + '" data-name="' + esc(x.name || x.ticker) + '">' + esc(x.name || x.ticker) + '</span>' +
          '<i class="mf-delta ' + dcls + '" title="区间内名次变化">' + dtxt + '</i>' +
          '<span class="mf-lead">上榜<b>' + x.cnt + '</b></span>' +
        '</div>' +
        '<div class="mf-seq">' + seq + '</div>' +
        '<div class="mf-stats">' +
          '<span>前' + FN + '名<b>' + x.enterN + '</b>档</span>' +
          '<span>同花顺最好<b>#' + x.best + '</b></span>' +
          '<span class="em">东财最新<b>' + (x.emLast == null ? '—' : '#' + x.emLast) + '</b></span>' +
          '<span>区间<b>' + n + '</b>档</span>' +
        '</div>' +
        '</div>';
    }
    if (!show.length) html = '<div class="mf-empty">所选区间没有进入前' + STAGE + '名的股票</div>';
    else if (board.total > DEFAULT_SHOW && !state.showAll) {
      html += '<button type="button" class="mf-more" id="mfMoreBtn">显示全部 ' + board.total + ' 只</button>';
    }
    box.innerHTML = html;
    var more = $('mfMoreBtn');
    if (more) more.addEventListener('click', function () { state.showAll = true; render(); });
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
    var now = Date.now();
    var from = now - state.hours * 3600 * 1000;
    var url = '/api/records/range?limit=' + MAX_SLOTS + '&from=' + Math.round(from) + '&to=' + Math.round(now);
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return { ok: false }; });
    }).then(function (d) {
      if (loadingKey !== key) return;
      loadingKey = '';
      if (!d || !d.ok || !Array.isArray(d.times) || !Array.isArray(d.rows)) {
        $('mfList').innerHTML = '<div class="mf-empty">高频数据加载失败，点右上角「刷新」重试</div>';
        updateMeta(0, 0);
        return;
      }
      var series = compactSeries(d);
      cache[key] = series;
      if (rangeKey() === key) {
        state.data = series;
        state.showAll = false;
        render();
      }
    }).catch(function () {
      if (loadingKey !== key) return;
      loadingKey = '';
      $('mfList').innerHTML = '<div class="mf-empty">高频数据加载失败，点右上角「刷新」重试</div>';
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
    window.scrollTo(0, savedScroll || 0);
  }

  var entry = $('mfBtn');
  if (entry) entry.addEventListener('click', open);
  var back = $('mfBack');
  if (back) back.addEventListener('click', close);
  var refresh = $('mfRefresh');
  if (refresh) refresh.addEventListener('click', function () {
    cache = Object.create(null);
    state.showAll = false;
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
    var b = e.target.closest ? e.target.closest('button[data-hours]') : null;
    if (!b) return;
    var h = Number(b.dataset.hours);
    if (!h || h === state.hours) return;
    state.hours = h;
    state.showAll = false;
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

  var listBox = $('mfList');
  if (listBox) listBox.addEventListener('click', function (e) {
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