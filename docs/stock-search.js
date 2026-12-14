/* 聚焦 · 股票搜索（代码 / 名称 / 拼音首字母 / 全拼）
 * 三个页面共用这一份：24h、排名、高频。
 * 依赖 pinyin-map.js（window.FuyaoPyMap）。
 *
 * 用法：
 *   FuyaoStockSearch.mount(inputEl, {
 *     getList: function () { return [{name, ticker, rank}]; },
 *     onPick:  function (item, index) { ...定位... },
 *     placeholder: '搜代码 / 名称 / 首字母'
 *   });
 */
(function (global) {
  'use strict';

  var PY = global.FuyaoPyMap || {};

  /* ---------- 拼音 ---------- */

  function readsOf(ch) {
    var v = PY[ch];
    return v ? v.split('|') : null;
  }

  var varCache = {};

  /* 生成一只股票的全拼 / 首字母变体，多音字做笛卡尔积（上限 8 条，防爆炸） */
  function variants(name) {
    name = String(name || '');
    if (varCache[name]) return varCache[name];
    var fulls = [''];
    var inits = [''];
    for (var i = 0; i < name.length; i++) {
      var ch = name.charAt(i);
      var rs = readsOf(ch);
      if (!rs) continue; /* 非汉字（*ST / N / C / 数字）跳过 */
      var nf = [];
      var ni = [];
      for (var j = 0; j < fulls.length; j++) {
        for (var k = 0; k < rs.length && k < 3; k++) {
          nf.push(fulls[j] + rs[k]);
          ni.push(inits[j] + rs[k].charAt(0));
        }
      }
      fulls = nf.slice(0, 8);
      inits = ni.slice(0, 8);
    }
    var out = {
      fulls: fulls.filter(function (x) { return !!x; }),
      inits: inits.filter(function (x) { return !!x; })
    };
    varCache[name] = out;
    return out;
  }

  /* 纯数字：6 位代码；带前缀后缀也认 */
  function bareTicker(t) {
    return String(t || '').toLowerCase()
      .replace(/^(sh|sz|bj)/, '')
      .replace(/\.(sh|sz|bj)$/, '');
  }

  /* 匹配打分：0 = 不中；越大越靠前 */
  function score(item, rawQ) {
    var q = String(rawQ || '').toLowerCase().trim();
    if (!q) return 0;
    var nm = String(item.name || '');
    var bare = bareTicker(item.ticker);

    /* 代码：完整 / 前缀 / 中段 */
    var qn = bareTicker(q);
    if (/^\d{4,6}$/.test(qn)) {
      if (bare === qn) return 100;
      if (bare.indexOf(qn) === 0) return 94;
      if (bare.indexOf(qn) > 0) return 72;
    }

    /* 中文名 */
    var hit = nm.indexOf(q);
    if (hit >= 0) return hit === 0 ? 96 : 88;

    /* 拼音 */
    var v = variants(nm);
    var i;
    for (i = 0; i < v.fulls.length; i++) {
      if (v.fulls[i].indexOf(q) === 0) return 86;
    }
    for (i = 0; i < v.inits.length; i++) {
      if (v.inits[i].indexOf(q) === 0) return 82;
    }
    for (i = 0; i < v.fulls.length; i++) {
      if (v.fulls[i].indexOf(q) > 0) return 58;
    }
    for (i = 0; i < v.inits.length; i++) {
      if (v.inits[i].indexOf(q) > 0) return 54;
    }
    return 0;
  }

  /* ---------- 样式 ---------- */

  var STYLE_ID = 'fsSearchStyle';

  function injectCss() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = [
      '.fs-pop{position:fixed;z-index:100001;display:none;box-sizing:border-box;',
      'max-height:302px;overflow-y:auto;overscroll-behavior:contain;padding:5px;',
      'background:#fff;color:#16202e;border:1px solid rgba(0,0,0,.12);border-radius:11px;',
      'box-shadow:0 14px 34px rgba(31,45,65,.18);font-size:13px;line-height:1.35}',
      '.fs-pop.fs-dark{background:#131d30;color:#e6edf7;border-color:rgba(255,255,255,.14);',
      'box-shadow:0 16px 40px rgba(0,0,0,.42)}',
      '.fs-pop.on{display:block}',
      '.fs-item{display:flex;align-items:center;gap:7px;min-width:0;padding:7px 9px;',
      'border-radius:7px;cursor:pointer;white-space:nowrap;user-select:none}',
      '.fs-item.on,.fs-item:hover{background:rgba(255,154,94,.18)}',
      '.fs-name{font-weight:600;overflow:hidden;text-overflow:ellipsis}',
      '.fs-code{opacity:.55;font-variant-numeric:tabular-nums;font-size:11.5px}',
      '.fs-rank{margin-left:auto;font-size:11px;opacity:.5;padding-left:8px;flex:0 0 auto}',
      '.fs-empty{padding:13px 10px;text-align:center;opacity:.6;font-size:12.5px}',
      '.fs-mark{color:#e2681f;font-weight:700}',
      '@keyframes fsFlash{0%{opacity:1}18%{opacity:.3}36%{opacity:1}54%{opacity:.35}72%{opacity:1}100%{opacity:1}}',
      '.fs-flash{animation:fsFlash 1.5s ease-out}'
    ].join('');
    document.head.appendChild(st);
  }

  function isLightPage() {
    try {
      var bg = getComputedStyle(document.body).backgroundColor || '';
      var m = bg.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
      if (!m) return true;
      var l = (0.2126 * (+m[1]) + 0.7152 * (+m[2]) + 0.0722 * (+m[3])) / 255;
      return l > 0.55;
    } catch (e) { return true; }
  }

  /* ---------- 高亮工具 ---------- */

  function flash(el, ms) {
    if (!el) return;
    el.classList.remove('fs-flash');
    /* 强制重排，保证连续两次选择都能重新播放动画 */
    void el.getBoundingClientRect();
    el.classList.add('fs-flash');
    setTimeout(function () { el.classList.remove('fs-flash'); }, ms || 1500);
  }

  /* ---------- 挂载 ---------- */

  function mount(input, opts) {
    if (!input || input.__fsMounted) return null;
    input.__fsMounted = 1;
    opts = opts || {};
    injectCss();

    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    if (opts.placeholder) input.setAttribute('placeholder', opts.placeholder);

    var pop = document.createElement('div');
    pop.className = 'fs-pop';
    document.body.appendChild(pop);

    var items = [];
    var active = -1;
    var timer = null;
    var openState = false;

    function place() {
      var r = input.getBoundingClientRect();
      var w = Math.max(r.width, 208);
      var below = window.innerHeight - r.bottom;
      var h = pop.offsetHeight || 0;
      var openUp = below < Math.min(h + 10, 300) && r.top > below;
      pop.style.left = Math.round(Math.max(6, Math.min(r.left, window.innerWidth - w - 6))) + 'px';
      pop.style.width = Math.round(w) + 'px';
      if (openUp) {
        pop.style.top = '';
        pop.style.bottom = Math.round(window.innerHeight - r.top + 5) + 'px';
      } else {
        pop.style.bottom = '';
        pop.style.top = Math.round(r.bottom + 5) + 'px';
      }
    }

    function close() {
      openState = false;
      active = -1;
      pop.classList.remove('on');
      input.setAttribute('aria-expanded', 'false');
    }

    function render(q) {
      if (!q) { close(); return; }
      var list = (opts.getList && opts.getList()) || [];
      var scored = [];
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!it) continue;
        var s = score(it, q);
        if (s > 0) scored.push({ it: it, s: s, i: i });
      }
      scored.sort(function (a, b) {
        if (b.s !== a.s) return b.s - a.s;
        return (a.it.rank || a.i + 1) - (b.it.rank || b.i + 1);
      });
      items = scored.slice(0, 12);
      active = items.length ? 0 : -1;

      pop.classList.toggle('fs-dark', !isLightPage());
      pop.innerHTML = '';
      if (!items.length) {
        var em = document.createElement('div');
        em.className = 'fs-empty';
        em.textContent = '没有匹配「' + q + '」';
        pop.appendChild(em);
      } else {
        items.forEach(function (x, idx) {
          var it = x.it;
          var row = document.createElement('div');
          row.className = 'fs-item' + (idx === active ? ' on' : '');
          row.setAttribute('data-idx', String(idx));

          var nm = document.createElement('span');
          nm.className = 'fs-name';
          nm.textContent = it.name || '(未命名)';

          var cd = document.createElement('span');
          cd.className = 'fs-code';
          cd.textContent = bareTicker(it.ticker);

          var rk = document.createElement('span');
          rk.className = 'fs-rank';
          var rankNo = it.rank || (x.i + 1);
          rk.textContent = '第 ' + rankNo + ' 名';

          row.appendChild(nm);
          row.appendChild(cd);
          row.appendChild(rk);
          pop.appendChild(row);
        });
      }
      openState = true;
      pop.classList.add('on');
      input.setAttribute('aria-expanded', 'true');
      place();
    }

    function moveActive(delta) {
      if (!items.length) return;
      active = (active + delta + items.length) % items.length;
      var rows = pop.querySelectorAll('.fs-item');
      for (var i = 0; i < rows.length; i++) rows[i].classList.toggle('on', i === active);
      if (rows[active] && rows[active].scrollIntoView) rows[active].scrollIntoView({ block: 'nearest' });
    }

    function pick(idx) {
      var x = items[idx];
      if (!x) return;
      input.value = x.it.name || '';
      close();
      input.blur();
      if (opts.onPick) {
        try { opts.onPick(x.it, x.i); } catch (e) { /* 单页异常不影响搜索框 */ }
      }
    }

    input.addEventListener('input', function () {
      clearTimeout(timer);
      var v = input.value.trim();
      timer = setTimeout(function () { render(v); }, 90);
    });

    input.addEventListener('focus', function () {
      if (input.value.trim()) render(input.value.trim());
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
      else if (e.key === 'Enter') {
        if (openState && active >= 0) { e.preventDefault(); pick(active); }
      } else if (e.key === 'Escape') {
        close();
      }
    });

    input.addEventListener('blur', function () {
      setTimeout(function () {
        if (!pop.matches(':hover')) close();
      }, 160);
    });

    pop.addEventListener('mousedown', function (e) {
      var row = e.target.closest ? e.target.closest('.fs-item') : null;
      if (row) {
        e.preventDefault();
        pick(parseInt(row.getAttribute('data-idx'), 10));
      }
    });

    pop.addEventListener('touchstart', function (e) {
      var row = e.target.closest ? e.target.closest('.fs-item') : null;
      if (row) {
        e.preventDefault();
        pick(parseInt(row.getAttribute('data-idx'), 10));
      }
    }, { passive: false });

    window.addEventListener('resize', function () { if (openState) place(); });
    window.addEventListener('scroll', function () { if (openState) place(); }, true);
    document.addEventListener('mousedown', function (e) {
      if (openState && e.target !== input && !pop.contains(e.target)) close();
    });

    return { close: close, render: render };
  }

  global.FuyaoStockSearch = {
    mount: mount,
    score: score,
    variants: variants,
    flash: flash,
    bareTicker: bareTicker
  };
})(window);
