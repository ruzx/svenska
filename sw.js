// Service worker: the site works offline.
// Two caches: svenska-core-vN (html/js/css/icons/data; versioned, replaced on update) and
// svenska-audio-v1 (voice clips; filled on demand or by the offline-audio pack download; NEVER deleted on update).
// Code & data: network first (fresh when online). Audio and images: cache first.
// Bump CORE after publishing changes (tools/list_files.py does it for you).
const CORE = 'svenska-core-v6';
const AUDIO = 'svenska-audio-v1';
const fresh = (u) => fetch(new Request(u, { cache: 'reload' }));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CORE);
    let files = ['./', 'index.html', 'play.html', 'read.html', 'settings.html', 'data/files.json'];
    try { files = await (await fresh('data/files.json')).json(); } catch { /* offline */ }
    await Promise.allSettled(files.map(async (u) => { const r = await fresh(u); if (r.ok) await cache.put(u, r); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const audio = await caches.open(AUDIO);
    for (const k of await caches.keys()) {
      if (k === CORE || k === AUDIO || !k.startsWith('svenska-')) continue;
      if (/^svenska-v\d+$/.test(k)) {   // legacy single cache: keep its audio clips
        const old = await caches.open(k);
        for (const rq of await old.keys()) if (new URL(rq.url).pathname.includes('/audio/')) { const r = await old.match(rq); if (r) await audio.put(rq, r); }
      }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
const isImg = (p) => /\.(png|svg|woff2?)$/i.test(p);
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  e.respondWith((async () => {
    if (url.pathname.includes('/audio/')) {
      const cache = await caches.open(AUDIO);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok && r.status === 200) cache.put(req, r.clone());
        return r;
      } catch { return new Response('', { status: 504 }); }
    }
    const cache = await caches.open(CORE);
    const net = () => fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok && r.status === 200) cache.put(req, r.clone()); return r; });
    if (isImg(url.pathname)) {
      const hit = await cache.match(req);
      if (hit) return hit;
      return net().catch(() => new Response('', { status: 504 }));
    }
    try { return await net(); } catch {
      return (await cache.match(req, { ignoreSearch: req.mode === 'navigate' })) || new Response('Offline', { status: 503 });
    }
  })());
});
