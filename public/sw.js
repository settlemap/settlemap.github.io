// Offline fallback only. Every request goes to the network first, so a deploy shows up at once;
// what the network served is kept, and used only when the network fails (no signal on the road).
const CACHE = 'settlemap-v1';
const PRECACHE = ['/help/', '/zh/help/'];
const KEEP = /\.(js|css|svg|png|webmanifest)$|\/$|\.json$/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const nav = req.mode === 'navigate';
  if (!nav && !KEEP.test(url.pathname)) return;
  e.respondWith(fetch(req).then((res) => {
    const big = +(res.headers.get('content-length') || 0) > 3e6;
    if (res.ok && !big) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreSearch: nav }))
    || (nav ? (await caches.match(url.pathname.startsWith('/zh') ? '/zh/help/' : '/help/')) || (await caches.match('/')) : undefined)
    || Response.error()));
});
