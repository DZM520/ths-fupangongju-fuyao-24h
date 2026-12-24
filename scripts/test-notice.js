'use strict';
/**
 * 系统公告推送（public\shared-notice.js）端到端回归：
 * 隔离临时数据目录 + 临时端口 18792 + 本地模拟清单 18793 + 无头 Edge（CDP），不碰正式服务与真实数据。
 * 覆盖：弹窗内容/链接/按钮样式、更多公告列表、我知道了已读队列、轮询推送、X 关闭、
 *       SPA 常驻 iframe 只弹一份、HTML 注入防护、清单 404 静默、三种手机尺寸无溢出。
 * 运行：node scripts/test-notice.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, '_shot_notice');
const TMP = path.join(SHOTS, '_tmp_' + process.pid);
const DATA = path.join(TMP, 'data');
const PORT = 18792;
const BASE = 'http://127.0.0.1:' + PORT;
const FEED_PORT = 18793;
const FEED_BASE = 'http://127.0.0.1:' + FEED_PORT;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DBG_PORT = 9317;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passCount = 0;
function ok(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  passCount++;
  console.log('  PASS ' + msg);
}
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error('FAIL: ' + msg + ' | 实际=' + a + ' 期望=' + e);
  passCount++;
  console.log('  PASS ' + msg);
}

let feedText = 'window.FuyaoNotices={items:[]};';
function setFeed(items) {
  feedText = 'window.FuyaoNotices=' + JSON.stringify({ updated: '2026-12-24 22:30', items }) + ';';
}
const A1 = {
  id: '2026-12-24-a1',
  title: '系统公告功能上线啦',
  date: '2026-12-24',
  body: [
    '# 聚焦 v13.8.5 重要公告',
    '以后重要通知会通过这个窗口推送，**无需刷新页面**，最多 60 秒送达。',
    '官网 https://example.com/download',
    '反馈 [点这里](https://example.com/feedback)',
    '! 软件完全免费，无付费服务。'
  ]
};
const A2 = { id: '2026-12-20-a2', title: '历史公告示例', date: '2026-12-20', body: ['第二条测试公告'] };
const A3 = { id: '2026-12-24-a3', title: '新推送测试', date: '2026-12-24', body: ['页面开着时轮询推送'] };
const A4 = {
  id: '2026-12-24-a4',
  title: '<img src=x onerror="window.__xss=1">注入测试',
  date: '2026-12-24',
  body: ['<script>window.__xss=2<\/script> **粗体**保留', '# <b>重点</b>只当文本']
};

(async () => {
  const hardKill = setTimeout(() => { console.error('!! test-notice 超过 180 秒未结束，强制退出'); process.exit(2); }, 180000);
  hardKill.unref && hardKill.unref();
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({ apiKey: '', port: PORT }));
  setFeed([A1, A2]);

  const feedSrv = http.createServer((req, res) => {
    if (req.url.indexOf('/feed.js') === 0) {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      res.end(feedText);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  await new Promise((r) => feedSrv.listen(FEED_PORT, '127.0.0.1', r));

  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      FUYAO_DATA_DIR: DATA, FUYAO_PORT: String(PORT), FUYAO_NO_SCHED: '1', FUYAO_NO_DISCOVERY: '1'
    }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  let srvOut = '';
  srv.stdout.on('data', (b) => { srvOut += String(b); });
  srv.stderr.on('data', (b) => { srvOut += String(b); });

  let edge = null;
  let ws = null;
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try { const r = await fetch(BASE + '/api/health'); if (r.ok) { ready = true; break; } } catch (_) {}
      await sleep(250);
    }
    if (!ready) throw new Error('临时服务启动失败：' + srvOut.slice(0, 400));

    console.log('== 1. 七个页面都外链 shared-notice.js 且文件可取');
    for (const pg of ['dashboard.html', 'trend.html', 'freq.html', 'limit.html', 'history.html', 'lianban.html', 'notes.html']) {
      const r = await fetch(BASE + '/' + pg);
      const html = await r.text();
      ok(html.includes('<script src="shared-notice.js"></script>'), pg + ' 引入 shared-notice.js');
    }
    {
      const r = await fetch(BASE + '/shared-notice.js');
      const js = await r.text();
      ok(r.status === 200 && js.includes('FuyaoNoticeCenter'), 'shared-notice.js 可取且内容正确');
    }

    console.log('== 2. 启动无头 Edge');
    const profile = path.join(TMP, 'edge-profile');
    edge = spawn(EDGE, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-sync',
      '--remote-debugging-port=' + DBG_PORT, '--user-data-dir=' + profile,
      '--window-size=1440,900', '--allow-file-access-from-files', '--hide-scrollbars', 'about:blank'
    ], { stdio: 'ignore' });
    let target = null;
    for (let i = 0; i < 100 && !target; i++) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + DBG_PORT + '/json/list')).json();
        const pages = list.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl && !/^edge:/i.test(t.url || ''));
        target = pages.find((t) => t.url === 'about:blank') || pages[0] || null;
      } catch (_) {}
      if (!target) await sleep(200);
    }
    if (!target) throw new Error('Edge DevTools 目标未就绪');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('WebSocket 打开超时')), 8000);
      ws.addEventListener('open', () => { clearTimeout(t); res(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(t); rej(new Error('WebSocket 连接失败')); }, { once: true });
    });
    console.log('  Edge 目标已连接：' + target.url);

    let mid = 0;
    const pending = new Map();
    const loadWaiters = [];
    ws.addEventListener('message', (ev2) => {
      let m;
      try { m = JSON.parse(ev2.data); } catch (_) { return; }
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
      } else if (m.method === 'Page.loadEventFired') {
        loadWaiters.splice(0).forEach((f) => f());
      }
    });
    const send = (method, params) => new Promise((res, rej) => {
      const id = ++mid; pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    async function ev(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails.exception && r.exceptionDetails.exception.description;
        throw new Error('页面求值异常：' + (d || JSON.stringify(r.exceptionDetails)));
      }
      return r.result ? r.result.value : undefined;
    }
    async function nav(url) {
      const loaded = new Promise((res) => loadWaiters.push(res));
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(12000)]);
      for (let i = 0; i < 40; i++) {
        try { if (await ev('document.readyState') === 'complete') break; } catch (_) {}
        await sleep(100);
      }
      await sleep(300);
    }
    async function viewport(w, h) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await sleep(250);
    }
    async function shot(name) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    }
    async function prefs(url, pollMs) {
      await nav(BASE + '/download.html');
      await ev(`localStorage.clear(); localStorage.setItem('fuyao_notice_url', ${JSON.stringify(url)}); localStorage.setItem('fuyao_notice_poll_ms', ${JSON.stringify(String(pollMs))}); 'ok'`);
    }
    async function waitMask(expectOpen, timeout) {
      const t0 = Date.now();
      while (Date.now() - t0 < (timeout || 8000)) {
        let cur = null;
        try { cur = await ev(`(function(){var m=document.getElementById('fnNoticeMask'); return !!(m && m.classList.contains('open'));})()`); } catch (_) {}
        if (cur === expectOpen) return true;
        await sleep(120);
      }
      return false;
    }
    const OPEN = `(function(){var m=document.getElementById('fnNoticeMask');return !!(m&&m.classList.contains('open'));})()`;
    const STATE = `(function(){return window.FuyaoNoticeCenter ? window.FuyaoNoticeCenter.state : null;})()`;

    console.log('== 3. 桌面 1440×900：首屏自动弹出 + 内容/样式/链接');
    await prefs(FEED_BASE + '/feed.js', 1500);
    setFeed([A1, A2]);
    await nav(BASE + '/');
    ok(await waitMask(true, 7000), 'dashboard 首屏自动弹出系统公告');
    const detail = await ev(`(function(){
      var m=document.getElementById('fnNoticeMask'), box=m.querySelector('.fn-notice-box'), card=m.querySelector('.fn-notice-card');
      var r=box.getBoundingClientRect(), mr=m.getBoundingClientRect();
      var b1=document.getElementById('fnNoticeMore'), b2=document.getElementById('fnNoticeOk');
      var cs=function(el){return getComputedStyle(el)};
      function rect(el){var q=el.getBoundingClientRect();return {x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.width),h:Math.round(q.height)}};
      return {
        maskDisplay: cs(m).display,
        maskRect: {w:Math.round(mr.width),h:Math.round(mr.height)},
        boxRect: rect(box),
        vw: innerWidth, vh: innerHeight,
        scrollW: document.documentElement.scrollWidth,
        title: m.querySelector('.fn-notice-title').textContent,
        headline: m.querySelector('.fn-notice-headline').textContent,
        date: m.querySelector('.fn-notice-date').textContent,
        h: m.querySelector('.fn-notice-h') ? m.querySelector('.fn-notice-h').textContent : '',
        hColor: m.querySelector('.fn-notice-h') ? cs(m.querySelector('.fn-notice-h')).color : '',
        strong: m.querySelector('.fn-notice-strong') ? m.querySelector('.fn-notice-strong').textContent : '',
        strongWeight: m.querySelector('.fn-notice-strong') ? cs(m.querySelector('.fn-notice-strong')).fontWeight : '',
        links: Array.prototype.map.call(m.querySelectorAll('.fn-notice-link'), function(a){return {t:a.textContent,href:a.getAttribute('href'),color:cs(a).color};}),
        note: m.querySelector('.fn-notice-note') ? m.querySelector('.fn-notice-note').textContent : '',
        btnMore: b1.textContent, btnOk: b2.textContent,
        btnMoreRect: rect(b1), btnOkRect: rect(b2),
        btnMoreBg: cs(b1).backgroundColor, btnMoreColor: cs(b1).color, btnMoreBorder: cs(b1).borderTopColor,
        btnOkBg: cs(b2).backgroundColor, btnOkColor: cs(b2).color,
        boxBg: cs(box).backgroundColor,
        cardOverflow: cs(card).overflowY
      };
    })()`);
    eq(detail.maskDisplay, 'flex', '遮罩显示为 flex');
    eq(detail.maskRect, { w: 1440, h: 900 }, '遮罩铺满视口 1440×900');
    ok(detail.boxRect.x >= 0 && detail.boxRect.y >= 0 && detail.boxRect.x + detail.boxRect.w <= 1440 && detail.boxRect.y + detail.boxRect.h <= 900, '弹窗完整落在 1440×900 视口内 ' + JSON.stringify(detail.boxRect));
    ok(detail.scrollW <= detail.vw, '页面无横向溢出 scrollWidth=' + detail.scrollW + ' / ' + detail.vw);
    eq(detail.title, '系统公告', '弹窗标题=系统公告');
    eq(detail.headline, '系统公告功能上线啦', '公告标题');
    eq(detail.date, '发布时间：2026年12月24日', '发布时间格式');
    eq(detail.h, '聚焦 v13.8.5 重要公告', '蓝色重点行');
    eq(detail.hColor, 'rgb(78, 161, 255)', '重点行蓝色');
    eq(detail.strong, '无需刷新页面', '**加粗** 生效');
    eq(detail.links, [
      { t: 'https://example.com/download', href: 'https://example.com/download', color: 'rgb(78, 161, 255)' },
      { t: '点这里', href: 'https://example.com/feedback', color: 'rgb(78, 161, 255)' }
    ], '裸网址与 [文字](链接) 都成蓝色可点链接');
    eq(detail.note, '软件完全免费，无付费服务。', '灰色小字提示');
    eq(detail.btnMore, '更多公告', '左按钮=更多公告');
    eq(detail.btnOk, '我知道了', '右按钮=我知道了');
    eq(detail.btnOkBg, 'rgb(26, 140, 255)', '我知道了 蓝底');
    eq(detail.btnOkColor, 'rgb(255, 255, 255)', '我知道了 白字');
    eq(detail.btnMoreBg, 'rgba(0, 0, 0, 0)', '更多公告 透明底');
    eq(detail.btnMoreColor, 'rgb(63, 155, 255)', '更多公告 蓝字');
    eq(detail.boxBg, 'rgb(26, 31, 39)', '弹窗深色底 #1a1f27');
    ok(detail.btnMoreRect.w > 150 && detail.btnOkRect.w > 150 && Math.abs(detail.btnMoreRect.w - detail.btnOkRect.w) <= 2, '两个按钮等宽 ' + detail.btnMoreRect.w + '/' + detail.btnOkRect.w);
    eq(detail.cardOverflow, 'auto', '卡片可滚动');
    await shot('desktop_1440x900_detail.png');

    console.log('== 4. SPA 常驻 iframe 场景只存在一份弹窗');
    await sleep(1600);
    const spa = await ev(`(function(){
      var iframes=document.querySelectorAll('iframe');
      var framesWithMask=0;
      iframes.forEach(function(f){ try{ if(f.contentDocument && f.contentDocument.getElementById('fnNoticeMask')) framesWithMask++; }catch(e){} });
      var center=document.elementFromPoint(innerWidth/2, innerHeight/2);
      return { ifr: iframes.length, framesWithMask: framesWithMask, topMasks: document.querySelectorAll('#fnNoticeMask').length, centerInMask: !!(center && center.closest && center.closest('#fnNoticeMask')) };
    })()`);
    eq(spa.topMasks, 1, '顶层页面只有 1 个弹窗');
    eq(spa.framesWithMask, 0, 'iframe 子页均未创建弹窗（已加载 iframe 数=' + spa.ifr + '）');
    ok(spa.centerInMask, '弹窗位于最上层（视口中心命中弹窗）');

    console.log('== 5. 链接点击走外部打开（window.open 分支）');
    await ev(`(function(){ window.__openedUrl=''; window.open=function(u){ window.__openedUrl=u; return {closed:false}; }; return 'ok'; })()`);
    await ev(`document.querySelector('#fnNoticeMask .fn-notice-link').click(); 'ok'`);
    eq(await ev('window.__openedUrl'), 'https://example.com/download', '点击链接调用外部打开，未改变当前页');

    console.log('== 6. 更多公告列表 / 切换详情 / 我知道了 / 未读队列');
    await ev(`document.getElementById('fnNoticeMore').click(); 'ok'`);
    const list = await ev(`(function(){var m=document.getElementById('fnNoticeMask'); return {
      st: window.FuyaoNoticeCenter.state,
      items: Array.prototype.map.call(m.querySelectorAll('.fn-notice-list-item'), function(b){return {id:b.getAttribute('data-id'), text:b.textContent, unread:!!b.querySelector('.fn-notice-unread')};}),
      more: document.getElementById('fnNoticeMore').textContent
    };})()`);
    eq(list.st.view, 'list', '点「更多公告」切到列表');
    eq(list.items.length, 2, '列表显示全部 2 条公告');
    ok(list.items[0].id === A1.id && list.items[0].unread === true && list.items[0].text.indexOf(A1.title) >= 0, '列表第 1 条为最新未读公告');
    ok(list.items[1].id === A2.id && list.items[1].unread === true && list.items[1].text.indexOf(A2.title) >= 0, '列表第 2 条为更早未读公告');
    eq(list.more, '返回', '列表视图左按钮变「返回」');
    await shot('desktop_1440x900_list.png');
    await ev(`document.querySelector('.fn-notice-list-item[data-id="${A2.id}"]').click(); 'ok'`);
    const item2 = await ev(`(function(){var m=document.getElementById('fnNoticeMask');return {headline:m.querySelector('.fn-notice-headline').textContent,date:m.querySelector('.fn-notice-date').textContent,more:document.getElementById('fnNoticeMore').textContent};})()`);
    eq(item2, { headline: A2.title, date: '发布时间：2026年12月20日', more: '更多公告' }, '点列表项切到该公告详情');
    await ev(`document.getElementById('fnNoticeMore').click(); 'ok'`);
    await ev(`document.querySelector('.fn-notice-list-item[data-id="${A1.id}"]').click(); 'ok'`);
    await ev(`document.getElementById('fnNoticeOk').click(); 'ok'`);
    await sleep(450);
    let st = await ev(STATE);
    ok(st.open && st.curId === A2.id, '点「我知道了」：当前已读关闭后自动接着弹下一条未读（' + JSON.stringify(st) + '）');
    const ack1 = await ev(`JSON.parse(localStorage.getItem('fuyao_notice_ack_v1')||'{}')`);
    ok(!!ack1[A1.id] && !ack1[A2.id], '已读记录只写入已确认的 a1');
    await ev(`document.getElementById('fnNoticeOk').click(); 'ok'`);
    await sleep(600);
    ok(!(await ev(OPEN)), '第二条也点「我知道了」后弹窗关闭');
    eq(await ev(`(function(){var o=JSON.parse(localStorage.getItem('fuyao_notice_ack_v1')||'{}');return Object.keys(o).sort();})()`), [A1.id, A2.id].sort(), '两条都已记入已读');
    await shot('desktop_1440x900_closed.png');

    console.log('== 7. 刷新不再重复弹 + 页面开着时轮询推送新公告');
    await nav(BASE + '/');
    await sleep(3400);
    ok(!(await ev(OPEN)), '已读公告刷新后不再弹出');
    setFeed([A3, A1, A2]);
    ok(await waitMask(true, 5000), '页面保持打开：新增未读公告在轮询周期内自动弹出');
    eq(await ev(`document.querySelector('#fnNoticeMask .fn-notice-headline').textContent`), A3.title, '轮询弹出的内容为最新公告');

    console.log('== 8. X 关闭记已读 + HTML 注入防护');
    setFeed([A4, A3, A1, A2]);
    await ev(`document.querySelector('#fnNoticeMask .fn-notice-x').click(); 'ok'`);
    ok(await waitMask(true, 3000), '点右上角 × 关闭当前并记已读，随后弹出下一条未读');
    await sleep(200);
    const xss = await ev(`(function(){
      var m=document.getElementById('fnNoticeMask');
      return {
        xss: (typeof window.__xss === 'undefined') ? 'none' : String(window.__xss),
        injected: m.querySelectorAll('img,b,script').length,
        headline: m.querySelector('.fn-notice-headline').textContent,
        strong: m.querySelector('.fn-notice-strong') ? m.querySelector('.fn-notice-strong').textContent : '',
        firstP: m.querySelector('.fn-notice-p') ? m.querySelector('.fn-notice-p').textContent : ''
      };
    })()`);
    eq(xss.xss, 'none', '标题/正文里的 onerror / script 未执行');
    eq(xss.injected, 0, '清单内容里的 img/b/script 标签未注入 DOM');
    ok(xss.headline.indexOf('<img src=x') === 0, '标题按纯文本显示');
    eq(xss.strong, '粗体', '转义后 **加粗** 仍正常');
    ok(xss.firstP.indexOf('<script>window.__xss=2</script>') >= 0, '正文 script 原样当文本显示');
    const ackNow = await ev(`JSON.parse(localStorage.getItem('fuyao_notice_ack_v1')||'{}')`);
    ok(!!ackNow[A3.id], '× 关闭已把上一条 a3 记已读');
    const ackNow2 = await ev(`JSON.parse(localStorage.getItem('fuyao_notice_ack_v1')||'{}')`);
    ok(!ackNow2[A4.id], '尚在显示的 a4 还未记已读');
    await ev(`document.getElementById('fnNoticeOk').click(); 'ok'`);

    console.log('== 9. 清单 404：静默不弹、不影响页面');
    await prefs(FEED_BASE + '/missing.js', 1500);
    await nav(BASE + '/trend');
    await sleep(3200);
    ok(!(await ev(OPEN)), '清单取不到时不弹窗');
    ok(await ev(`typeof window.FuyaoNoticeCenter === 'object'`), '清单失败不影响公告组件初始化');

    console.log('== 10. 手机尺寸 390×844 / 360×740 / 320×568 弹窗不溢出');
    for (const vp of [[390, 844], [360, 740], [320, 568]]) {
      await viewport(vp[0], vp[1]);
      await ev(`localStorage.setItem('fuyao_notice_url', ${JSON.stringify(FEED_BASE + '/feed.js')}); localStorage.setItem('fuyao_notice_poll_ms','1500'); localStorage.removeItem('fuyao_notice_ack_v1'); 'ok'`);
      setFeed([A1, A2]);
      await nav(BASE + '/');
      ok(await waitMask(true, 7000), vp[0] + '×' + vp[1] + ' 弹窗弹出');
      const m = await ev(`(function(){
        var mask=document.getElementById('fnNoticeMask'), box=mask.querySelector('.fn-notice-box'), card=mask.querySelector('.fn-notice-card');
        var b1=document.getElementById('fnNoticeMore'), b2=document.getElementById('fnNoticeOk');
        function rect(el){var q=el.getBoundingClientRect();return {x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.width),h:Math.round(q.height),r:Math.round(q.right),b:Math.round(q.bottom)};};
        return {
          vw: innerWidth, vh: innerHeight,
          scrollW: document.documentElement.scrollWidth,
          box: rect(box), b1: rect(b1), b2: rect(b2),
          b1Clip: b1.scrollWidth > b1.clientWidth + 1 || b2.scrollWidth > b2.clientWidth + 1,
          cardScroll: card.scrollHeight > card.clientHeight,
          title: mask.querySelector('.fn-notice-headline').textContent,
          fontSize: getComputedStyle(mask.querySelector('.fn-notice-p')).fontSize
        };
      })()`);
      const W = vp[0], H = vp[1];
      ok(m.box.x >= 0 && m.box.y >= 0 && m.box.r <= W && m.box.b <= H, `弹窗外框在 ${W}×${H} 视口内 ${JSON.stringify(m.box)}`);
      ok(m.b1.x >= 0 && m.b1.r <= W && m.b1.b <= H && m.b2.x >= 0 && m.b2.r <= W && m.b2.b <= H, `两个按钮完整可见 ${JSON.stringify(m.b1)} / ${JSON.stringify(m.b2)}`);
      ok(!m.b1Clip, '按钮文字未被裁切');
      ok(m.scrollW <= m.vw, `页面无横向溢出 ${m.scrollW}/${m.vw}`);
      ok(m.box.w <= W - 20, `弹窗两侧留边 宽=${m.box.w}`);
      eq(m.title, A1.title, '手机端公告内容正常');
      await shot(`mobile_${W}x${H}.png`);
    }

    console.log('');
    console.log('✓ test-notice 全部通过（' + passCount + ' 项断言），截图目录：' + SHOTS);
  } catch (e) {
    console.error(String(e && e.stack || e));
    process.exitCode = 1;
  } finally {
    try { ws && ws.close(); } catch (_) {}
    try { edge && edge.kill(); } catch (_) {}
    try { srv && srv.kill(); } catch (_) {}
    try { feedSrv.close(); } catch (_) {}
    await sleep(500);
    for (let i = 0; i < 3; i++) {
      try { fs.rmSync(TMP, { recursive: true, force: true }); break; } catch (_) { await sleep(400); }
    }
    setTimeout(() => process.exit(process.exitCode || 0), 200);
  }
})();