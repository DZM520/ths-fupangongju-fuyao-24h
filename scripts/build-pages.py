# -*- coding: utf-8 -*-
"""把 share-site/ios 的桌面同源静态页打包成 GitHub Pages 站点（docs/ 根目录）。

与 ios/build-ios.py 的区别：
- 页面直接放在 docs/ 根（Pages 的站点根），因此需要把「/ios/ 子目录」的本地判定
  扩展成「本站即是静态站」，导航、图标、连板数据层才会按本地文件的方式工作。
- 隐藏 API Key 卡片（公开站的数据来自仓库里的 docs 数据 + 东财公开接口，不需要用户 Key）。
- 首次打开且本机无记录时，自动触发一次云端同步，避免访客看到空页面。
"""
import os
import re
import shutil
import json
import urllib.request
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
IOS = os.path.join(ROOT, 'share-site', 'ios')
DOCS = os.path.join(ROOT, 'docs')
PUBLIC = os.path.join(ROOT, 'public')
PAGES = ['index.html', 'trend.html', 'freq.html', 'limit.html']
ASSETS = ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.ico', 'manifest.webmanifest',
          'shared-theme-ui.js', 'theme-bg.js', 'shared-sync.js', 'pinyin-map.js', 'stock-search.js', 'version.js', 'update-check.js', 'unified.css',
          'shared-nav.js', 'shared-kline.js', 'block-drag.js', 'freq-seq.js']

STATIC_FLAG = '<script>window.__FUYAO_STATIC_HOST=true;</script>'
# 手机端一律按电脑版排版：布局视口写死 1280，浏览器按屏幕宽度整体缩放。
# 手机上的 @media(max-width:980/760/720/700/640/400) 与 JS 里的 innerWidth / matchMedia 判定
# 全部按 1280 走，因此拿到的是和电脑一模一样的导航条、侧栏、表格和表头。
DESKTOP_VIEWPORT = '<meta name="viewport" content="width=1280">'
DESKTOP_VIEW_CSS = ('<style id="fuyao-desktop-view">'
                    'html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}'
                    '</style>')
STATIC_SOURCES = """var CLOUD_SOURCES = [
    // 顺序按实测时效：raw.githubusercontent 每次都拿最新（_t 破缓存）；
    // 站点同源 times.json 跟 Pages 构建（约 1–2 分钟）；jsDelivr 会缓存到几小时前，只做兜底。
    'https://raw.githubusercontent.com/DZM520/ths-fupangongju-fuyao-24h/main/docs',
    (function () { try { return new URL('./', location.href).href.replace(/\\/$/, ''); } catch (e) { return ''; } })(),
    'https://fastly.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs',
    'https://cdn.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs',
    'https://gcore.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs'
  ];"""
AUTO_SYNC = """<script>
/* 公开站：每次打开（以及页面长时间挂着时）主动向云端增量同步，10 分钟冷却。
   之前只在「本机一条记录都没有」时同步一次，导致第二次打开永远停在旧数据。 */
(function () {
  var EVERY = 10 * 60 * 1000;
  var TIP = null;
  function tip(text, keep) {
    if (!TIP) {
      TIP = document.createElement('div');
      TIP.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:99999;padding:8px 12px;' +
        'border-radius:8px;background:rgba(32,28,26,.86);color:#fff;font-size:12px;' +
        'line-height:1.4;box-shadow:0 4px 14px rgba(0,0,0,.18);transition:opacity .3s';
      document.body.appendChild(TIP);
    }
    TIP.textContent = text;
    TIP.style.opacity = '1';
    if (!keep) setTimeout(function () { if (TIP) TIP.style.opacity = '0'; }, 2600);
  }
  function run(force) {
    try {
      var N = window.Native;
      if (!N || !N.stats || !N.cloudSync) return;
      var last = +(localStorage.getItem('fuyao.autoSyncAt') || 0);
      if (!force && Date.now() - last < EVERY) return;
      var st = JSON.parse(N.stats() || '{}');
      var s0 = JSON.parse(N.cloudSyncStatus() || '{}');
      if (s0 && s0.running) return;
      localStorage.setItem('fuyao.autoSyncAt', String(Date.now()));
      var first = !(st && st.total > 0);
      tip(first ? '首次打开，正在从云端同步历史数据…（约 30–60 秒）' : '正在检查云端新数据…', true);
      var b = document.getElementById('cloudSyncBtn');
      if (b) b.click(); else N.cloudSync();
      var t0 = Date.now();
      var timer = setInterval(function () {
        try {
          var s = JSON.parse(N.cloudSyncStatus() || '{}');
          if (s && !s.running) {
            clearInterval(timer);
            if (s.error) { tip('云端同步失败：' + s.error); return; }
            if ((s.added || 0) > 0) {
              tip('云端有 ' + s.added + ' 条新数据，正在刷新…', true);
              setTimeout(function () { location.reload(); }, 900);
            } else {
              tip('已是最新（云端共 ' + (s.cloudTotal || 0) + ' 条）');
            }
          } else if (Date.now() - t0 > 180000) {
            clearInterval(timer);
            tip('云端同步超时，可到「设置」手动重试');
          }
        } catch (e) { clearInterval(timer); }
      }, 1000);
    } catch (e) {}
  }
  window.addEventListener('load', function () { setTimeout(function () { run(false); }, 600); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) setTimeout(function () { run(false); }, 300);
  });
  setInterval(function () { if (!document.hidden) run(false); }, 5 * 60 * 1000);
})();
</script>
"""


NAV_GO = """<script>
/* 静态站兜底：页面里 goPage 有多份（shared-nav 一份、各页骨架一份），最后一份对
   不认识的页会直接 location.href = '/lianban.html'；Pages 站点在仓库子目录下，
   这个绝对路径会变成域名根的 404。这里统一改写成同目录相对文件名。 */
(function () {
  if (!window.__FUYAO_STATIC_HOST) return;
  var M = { '/': 'index.html', '/index.html': 'index.html', '/trend': 'trend.html',
            '/limit': 'limit.html', '/freq': 'freq.html',
            '/lianban': 'lianban.html', '/lianban.html': 'lianban.html' };
  window.goPage = function (p) {
    if (!p) return;
    var k = M[p];
    if (!k) {
      k = String(p).replace(/^\\/+/, '');
      if (!/\\.html?$/.test(k)) k = k.replace(/\\/$/, '') + '.html';
    }
    location.href = k + location.search;
  };
})();
</script>
"""

STATIC_LIMIT_FETCH = """<script>
/* 静态站（Pages）没有 /api/limit 后端：把连板情绪页的三类请求接到云端 JSON 快照。
   - /api/limit?limit=...       → data/limit-index.json（series）+ 最新 data/limit/<id>.json（latest）
   - /api/limit/snapshot?id=... → data/limit/<id>.json
   - /api/limit/capture         → 静态站只读，返回 skipped 不报错
   多源顺序与页面内 cloudFetchJson 一致（fastly → jsDelivr → gcore → raw）。 */
(function () {
  if (!window.__FUYAO_STATIC_HOST || window.__FUYAO_LIMIT_STATIC__) return;
  window.__FUYAO_LIMIT_STATIC__ = true;
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  if (!origFetch) return;
  var BASES = [
    'https://fastly.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
    'https://cdn.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
    'https://gcore.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
    'https://raw.githubusercontent.com/DZM520/ths-fupangongju-fuyao-24h/main'
  ];
  function jget(rel) {
    var i = 0;
    function next(lastErr) {
      if (i >= BASES.length) return Promise.reject(lastErr || new Error('云端源都取不到'));
      var base = BASES[i++];
      return origFetch(base + '/' + rel + '?_t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .catch(next);
    }
    return next();
  }
  function jsonResp(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  window.fetch = function (input, opts) {
    var url = typeof input === 'string' ? input : ((input && input.url) || '');
    if (url.indexOf('/api/limit') !== 0) return origFetch(input, opts);
    var qi = url.indexOf('?');
    var path = qi < 0 ? url : url.slice(0, qi);
    if (path === '/api/limit/snapshot') {
      var m = /[?&]id=([^&]+)/.exec(url);
      var sid = m ? decodeURIComponent(m[1]) : '';
      if (!sid) return Promise.resolve(jsonResp({ ok: false, error: '缺少 id' }, 400));
      return jget('data/limit/' + encodeURIComponent(sid) + '.json')
        .then(function (snap) { return jsonResp({ ok: true, snapshot: snap }); })
        .catch(function (e) { return jsonResp({ ok: false, error: e.message || '快照不存在' }, 404); });
    }
    if (path === '/api/limit/capture') {
      return Promise.resolve(jsonResp({ ok: true, skipped: true, preview: false, note: '静态站只读云端快照' }));
    }
    if (path === '/api/limit') {
      return jget('data/limit-index.json').then(function (idx) {
        var items = (idx && idx.items) || [];
        var series = items.map(function (it) {
          return { id: it.id, at: it.capturedAt || it.id, score: it.score, level: it.level || '' };
        });
        if (!items.length) return jsonResp({ ok: true, latest: null, series: [] });
        var last = items[items.length - 1];
        return jget('data/limit/' + encodeURIComponent(last.id) + '.json').then(function (snap) {
          return jsonResp({ ok: true, latest: snap, series: series });
        });
      }).catch(function (e) {
        return jsonResp({ ok: false, error: e.message || '云端连板数据读取失败', latest: null, series: [] });
      });
    }
    return Promise.resolve(jsonResp({ ok: false, error: '静态站不支持该接口' }, 404));
  };
})();
</script>
"""


def force_desktop_view(html: str) -> str:
    """把 viewport 换成固定 1280 的电脑版：手机上不再走 device-width 那套响应式。
    先把所有 viewport 删干净（有的页面自带两份），再在 charset 后面插一份；
    否则后出现的 device-width 会把固定宽度盖回去。"""
    metas = re.findall(r'<meta[^>]*name="viewport"[^>]*>', html, flags=re.I)
    if not metas:
        raise AssertionError('页面里没有 viewport meta，无法固定成电脑版')
    html = re.sub(r'<meta[^>]*name="viewport"[^>]*>', '', html, flags=re.I)
    m = re.search(r'<meta[^>]*charset[^>]*>', html, flags=re.I)
    if m:
        return html[:m.end()] + DESKTOP_VIEWPORT + html[m.end():]
    return html.replace('<head>', '<head>' + DESKTOP_VIEWPORT, 1)


def drop_static_only(html: str) -> str:
    """公开静态站没有这些端点，去掉会触发 404 的预取和 Service Worker 注册。"""
    html = re.sub(r"/\* 预取其余八个页面[\s\S]{0,1200}?\}\)\(\);", "", html)
    html = re.sub(r"<script>\s*if \('serviceWorker' in navigator\) \{[\s\S]{0,500}?</script>", "", html)
    # 日期占位逻辑没有 /api/records：静态站直接走当天兜底，不发 404 请求
    html = html.replace("if (!window.fetch) { settle(null); return; }",
                        "if (window.__FUYAO_STATIC_HOST || !window.fetch) { settle(null); return; }")
    # 情绪页静态版没有 /api/records：本地面板数据由静态快照接管，别向外发 404 请求
    html = html.replace("if (url.indexOf('/api/limit') !== 0) return origFetch(input, opts);",
                        "if (window.__FUYAO_STATIC_HOST && url.indexOf('/api/records') === 0) return Promise.resolve(new Response(JSON.stringify({ ok: false, items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));\n    if (url.indexOf('/api/limit') !== 0) return origFetch(input, opts);")
    return html


def drop_spa_nav(html: str) -> str:
    """spa-nav 用 iframe 常驻切页，路径按服务端 '/' 拼，静态站会 404 /trend、/limit，
    还会把 24h 页预载进隐藏 iframe（触发自动同步）。静态站直接退回普通跳转。"""
    html = re.sub(r"/\* 同文档切页内核[\s\S]{0,240}?spa-nav\.js[\s\S]{0,100}?\);", '', html)
    if 'spa-nav.js' in html:
        html = re.sub(r"document\.write\('[^']*spa-nav\.js[^']*'\);", '', html)
    return html


def patch_nav(html: str) -> str:
    """导航把「静态站」当成本地文件模式，但不能当成 iOS：iOS 产物没有连板页，
    inIos() 为真时会把 lianban 映射删掉、首页映射成 index.html 的反面。"""
    html = html.replace(
        "function isLocal() { return inIos() || location.protocol === 'file:'; }",
        "function isLocal() { return inIos() || location.protocol === 'file:' || window.__FUYAO_STATIC_HOST; }")
    if "var staticHost = !!window.__FUYAO_STATIC_HOST;" not in html:
        html = html.replace("var ios = inIos();",
                            "var ios = inIos();\n  var staticHost = !!window.__FUYAO_STATIC_HOST;", 1)
    html = html.replace("'/':      ios ? 'index.html' : 'dashboard.html',",
                        "'/':      (ios || staticHost) ? 'index.html' : 'dashboard.html',")
    html = html.replace("if (!ios) {", "if (!ios || staticHost) {")
    return html


def patch(html: str, is_index: bool) -> str:
    # 1) 静态站标记，供各处的「本地/App」判定复用
    assert '<head>' in html
    # 1.5) 手机强制电脑版：固定 1280 布局视口 + 关掉文字自动放大
    html = force_desktop_view(html)
    html = html.replace('<head>', '<head>' + STATIC_FLAG + DESKTOP_VIEW_CSS, 1)

    # 2) 把 /ios/ 判定扩展为「静态站」：导航改走同目录 html、连板数据层启用、图标走相对路径
    html = html.replace('/\\/ios\\//.test(pn)', '(/\\/ios\\//.test(pn)||window.__FUYAO_STATIC_HOST)')
    html = html.replace('/\\/ios\\//.test(p)', '(/\\/ios\\//.test(p)||window.__FUYAO_STATIC_HOST)')
    html = html.replace('var ios = /\\/ios\\//.test(pn);', 'var ios = true;')
    html = patch_nav(html)
    html = drop_spa_nav(html)
    html = drop_static_only(html)

    # 2.5) 云端源换序：jsDelivr 之前实测落后 3 小时，静态站优先 raw / 同源
    html = re.sub(r"var CLOUD_SOURCES = \[[\s\S]{0,1200}?\];", STATIC_SOURCES, html, count=1)

    # 3) 图标 / manifest 相对化（页面就在站点根）
    html = html.replace('../icon-192.png', 'icon-192.png')
    html = html.replace('../apple-touch-icon.png', 'apple-touch-icon.png')
    html = html.replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"')

    # 4) 公开站不需要 Key 卡：数据来自 docs 快照 + 东财公开接口
    html = html.replace('</head>', '<style>#keyPanel{display:none!important}'
                        '#fnNav button[data-page="/notes.html"]{display:none!important}'
                        '#fnNav button[data-page="/history.html"]{display:none!important}'
                        '</style></head>', 1)

    # 5) 笔记依赖本机同步服务，静态站没有实现，按钮直接删掉
    html = re.sub(r'<button type="button" data-page="/notes\.html"[^>]*>笔记</button>', '', html)

    if is_index:
        # 页面里 theme-ui 的注释文本也含「</body> 前<script>」字样，必须插到最后一个真实闭合标签前
        idx = html.rfind('</body>')
        assert idx > 0
        html = html[:idx] + AUTO_SYNC + html[idx:]
    idx = html.rfind('</body>')
    assert idx > 0
    html = html[:idx] + NAV_GO + html[idx:]
    return html


def build_lianban() -> str:
    """连板页：桌面端由 server.js 提供两个 a-share 接口，静态站用东财公开涨停池现算。"""
    src = os.path.join(PUBLIC, 'lianban.html')
    html = open(src, encoding='utf-8').read()
    # 本地/静态站不需要后端探针与 native 桥
    html = html.replace('<script src="api-base-boot.js"></script>', '', 1)
    html = html.replace('<script src="native.js"></script>', '', 1)
    html = html.replace('<head>', '<head>' + STATIC_FLAG + DESKTOP_VIEW_CSS, 1)
    html = force_desktop_view(html)
    html = html.replace('/\\/ios\\//.test(p)', '(/\\/ios\\//.test(p)||window.__FUYAO_STATIC_HOST)')
    html = html.replace('/\\/ios\\//.test(pn)', '(/\\/ios\\//.test(pn)||window.__FUYAO_STATIC_HOST)')
    html = html.replace('href="/unified.css"', 'href="unified.css"')
    html = html.replace('href="/icon-192.png?v=2"', 'href="icon-192.png"')
    html = drop_spa_nav(html)
    html = drop_static_only(html)
    # 东财池没有同花顺的「涨停原因」字段，原因分布改用行业分布，避免整块空白
    html = html.replace('涨停原因分布', '行业分布')
    html = html.replace('>涨停原因<', '>所属行业<')
    html = html.replace('数据：本机涨停池快照（东财 + 同花顺）', '数据：东财公开涨停池（静态站）')
    html = html.replace('30 日天梯', '连板天梯').replace('14 日天梯', '连板天梯')
    html = html.replace('</head>', '<style>#fnNav button[data-page="/notes.html"]{display:none!important}#fnNav button[data-page="/history.html"]{display:none!important}</style></head>', 1)
    html = re.sub(r'<button type="button" data-page="/notes\.html"[^>]*>笔记</button>', '', html)
    adapter_path = os.path.join(HERE, 'pages-lianban-adapter.js')
    adapter = open(adapter_path, encoding='utf-8').read()
    idx = html.rfind('</body>')
    assert idx > 0
    html = html[:idx] + '<script>\n' + adapter.replace('</script>', '<\\/script>') + '\n</script>' + NAV_GO + html[idx:]
    return html


RAW_CDN = 'https://raw.githubusercontent.com/DZM520/ths-fupangongju-fuyao-24h/main'


def http_json(url: str, timeout: int = 25):
    req = urllib.request.Request(url, headers={'User-Agent': 'fuyao-pages-build'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def build_ladder_file() -> None:
    """把云端收盘快照聚合成连板天梯（静态 JSON），页面只读这个小文件。
    东财 push2ex 的涨停池只认当天，传历史 date 也会返回今天的池子，不能拿来补历史。"""
    days = []
    skipped = []
    try:
        idx = http_json(RAW_CDN + '/data/limit-index.json')
        items = (idx.get('items') or [])[-24:]
        by_date = {}
        for it in items:
            sid = it.get('id')
            if not sid:
                continue
            try:
                snap = http_json(RAW_CDN + '/data/limit/' + quote(sid) + '.json')
            except Exception:
                continue
            d = str(snap.get('tradeDate') or sid[:10].replace('-', ''))
            up = snap.get('limitUp') or []
            # 同一交易日可能有多份快照（盘前重复抓取），只留时间戳最新的一份
            prev = by_date.get(d)
            if prev and prev[0] >= sid:
                continue
            # 单日涨停超过 200 家基本是抓取串数（历史峰值也就 200 出头），不进天梯
            if len(up) > 200:
                skipped.append('%s(%d)' % (d, len(up)))
                by_date.pop(d, None)
                continue
            counts, members, mx = {}, {}, 0
            for s in up:
                k = max(1, int(s.get('streak') or 1))
                counts[str(k)] = counts.get(str(k), 0) + 1
                members.setdefault(str(k), []).append({
                    'code': s.get('code'), 'name': s.get('name'),
                    'seal': s.get('sealFund') or 0, 't': s.get('firstSealAt') or ''
                })
                mx = max(mx, k)
            by_date[d] = (sid, {
                'date': d, 'total': len(up),
                'broken': len(snap.get('broken') or []), 'down': len(snap.get('down') or []),
                'max_streak': mx, 'counts': counts, 'members': members
            })
        days = [v[1] for v in by_date.values()]
        days.sort(key=lambda x: x['date'])
        obj = {'ok': True, 'days': days, 'count': len(days),
               'range': [days[0]['date'], days[-1]['date']] if days else [],
               'note': '云端收盘快照聚合（同一交易日去重）', 'source': 'cloud-snapshots'}
    except Exception as e:
        obj = {'ok': False, 'days': [], 'error': str(e)}
    out = os.path.join(DOCS, 'lianban-ladder.json')
    if not obj.get('ok') and os.path.exists(out):
        # 抓取偶发超时（raw.githubusercontent 本机不稳），不能把线上已有的天梯清空
        try:
            old = json.loads(open(out, encoding='utf-8').read() or '{}')
        except Exception:
            old = {}
        if old.get('days'):
            print('  %-12s 抓取失败(%s)，保留已有 %d 天快照' % ('lianban-ladder.json', obj.get('error'), len(old['days'])))
            return
    open(out, 'w', encoding='utf-8', newline='\n').write(
        json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    print('  %-12s %8d 字节 (%d 天%s)' % ('lianban-ladder.json', os.path.getsize(out), len(days),
                                     ('，跳过异常 ' + ','.join(skipped)) if skipped else ''))


def build_download():
    """下载页：public/download.html 是唯一源，docs/download/ 只是它的静态副本。
    站根绝对路径（/icon-512.png、/version.js）要改成同目录相对路径。"""
    src = os.path.join(PUBLIC, 'download.html')
    if not os.path.exists(src):
        print('  download/    跳过（public/download.html 不存在）')
        return
    html = open(src, encoding='utf-8').read()
    html = html.replace('src="/', 'src="./').replace('href="/', 'href="./')
    out_dir = os.path.join(DOCS, 'download')
    os.makedirs(out_dir, exist_ok=True)
    open(os.path.join(out_dir, 'index.html'), 'w', encoding='utf-8', newline='\n').write(html)
    for f in ('version.js', 'favicon.ico', 'icon-192.png', 'icon-512.png'):
        s = os.path.join(PUBLIC, f)
        if os.path.exists(s):
            shutil.copyfile(s, os.path.join(out_dir, f))
    print('  %-12s %8d 字节' % ('download/', len(html.encode('utf-8'))))


def build_manual():
    """使用说明：public/manual.html 是唯一源，docs/manual/ 是 Pages 静态副本。
    页面本身只用相对路径（icon-512.png / version.js），副本目录里带上这两个文件即可离线看。"""
    src = os.path.join(PUBLIC, 'manual.html')
    if not os.path.exists(src):
        print('  manual/      跳过（public/manual.html 不存在）')
        return
    html = open(src, encoding='utf-8').read()
    out_dir = os.path.join(DOCS, 'manual')
    os.makedirs(out_dir, exist_ok=True)
    open(os.path.join(out_dir, 'index.html'), 'w', encoding='utf-8', newline='\n').write(html)
    for f in ('version.js', 'favicon.ico', 'icon-192.png', 'icon-512.png'):
        s = os.path.join(PUBLIC, f)
        if os.path.exists(s):
            shutil.copyfile(s, os.path.join(out_dir, f))
    print('  %-12s %8d 字节' % ('manual/', len(html.encode('utf-8'))))


def main():
    os.makedirs(DOCS, exist_ok=True)
    for f in PAGES:
        src = os.path.join(IOS, f)
        html = open(src, encoding='utf-8').read()
        out = patch(html, f == 'index.html')
        if f == 'limit.html':
            out = out.replace('</head>', STATIC_LIMIT_FETCH + '</head>', 1)
        open(os.path.join(DOCS, f), 'w', encoding='utf-8', newline='\n').write(out)
        print('  %-12s %8d 字节' % (f, len(out.encode('utf-8'))))
    lb = build_lianban()
    open(os.path.join(DOCS, 'lianban.html'), 'w', encoding='utf-8', newline='\n').write(lb)
    print('  %-12s %8d 字节' % ('lianban.html', len(lb.encode('utf-8'))))
    build_ladder_file()
    for f in ASSETS:
        s = os.path.join(PUBLIC, f)
        if os.path.exists(s):
            shutil.copyfile(s, os.path.join(DOCS, f))
    # 独立文件形式的导航脚本也要按静态站规则改一遍（连板页用的是外链而不是内联）
    nav = os.path.join(DOCS, 'shared-nav.js')
    if os.path.exists(nav):
        t = open(nav, encoding='utf-8').read()
        open(nav, 'w', encoding='utf-8', newline='\n').write(drop_static_only(patch_nav(t)))
    # 下载页：public/download.html 是唯一源（Pages 侧同源副本，含 SHA-256 校验入口）
    build_download()
    # 使用说明：public/manual.html 是唯一源，下载页 / README / App 设置均指向同一份内容
    build_manual()
    print('已写入：', DOCS)


if __name__ == '__main__':
    main()
