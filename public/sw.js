// Service worker: offline app shell + a persistent cache for the encrypted media.
// Media files have random names and never change, so they are cached forever and pruned
// when the vault's track list no longer mentions them.
const V = new URL(self.location).searchParams.get('v') || 'dev';
const SHELL = `viruette-shell-${V}`, MEDIA = 'viruette-media-v1';

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', 'manifest.webmanifest']).catch(() => {}))); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('viruette-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'media-keep') e.waitUntil((async () => {
    const keep = new Set(e.data.files), c = await caches.open(MEDIA);
    for (const req of await c.keys()) if (!keep.has(req.url.split('/').pop())) await c.delete(req);
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const isMedia = url.pathname.includes('/media/');
  if (isMedia && url.pathname.endsWith('.bin')) {
    // stream copies and analysis are cached; full-size originals are fetched on demand only
    e.respondWith((async () => {
      const c = await caches.open(MEDIA), hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      const len = +res.headers.get('content-length') || 0;
      if (res.ok && res.status === 200 && len < 10 * 1024 * 1024) c.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }
  if (isMedia) { e.respondWith(fetch(req, { cache: 'no-store' }).then((r) => { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); return r; }).catch(() => caches.match(req))); return; }
  // app shell and artwork: fresh when online, cached copy when not
  const hashed = /\/assets\/.+-[\w-]{8,}\.\w+$/.test(url.pathname);
  e.respondWith((async () => {
    const c = await caches.open(SHELL);
    if (hashed) { const hit = await c.match(req); if (hit) return hit; }
    try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()).catch(() => {}); return res; }
    catch (err) { const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }); if (hit) return hit; if (req.mode === 'navigate') { const idx = await c.match('./'); if (idx) return idx; } throw err; }
  })());
});
