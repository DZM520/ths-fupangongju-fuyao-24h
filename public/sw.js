/* 同花顺热榜 PWA Service Worker
   策略：页面导航一律走网络（避免旧版 HTML 被缓存后闪回），
   静态资源网络优先 + 缓存兜底；/api/ 一律走网络（数据不能是旧的） */
const CACHE = 'fuyao-hot-v13.7.17';
const SHELL = [
  '/',
  '/trend',
  '/trend.js',
  '/freq.html',
  '/freq.js',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // 页面导航不缓存：宁可短暂白屏/等待，也不让旧版 HTML 先显示出来
  if (req.mode === 'navigate') return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
  );
});

