// Service worker: the site works offline.
// Two caches: svenska-core-vN (html/js/css/icons/data; versioned, replaced on update) and
// svenska-audio-v1 (voice clips; filled on demand or by the offline-audio pack download; NEVER deleted on update).
// Everything is served from the saved copy first, so repeat visits do not wait for the network. A new version is downloaded
// in the background (only the files whose hash in data/files.json changed) and takes over when the learner taps "Reload"
// or has closed the app. While developing on http://localhost files come from the network first.
// ALWAYS run tools/list_files.py before publishing: it bumps CORE, and without that visitors keep the old copy.
const CORE = 'svenska-core-v10';
const AUDIO = 'svenska-audio-v1';
const fresh = (u) => fetch(new Request(u, { cache: 'reload' }));

const LIST = 'data/files.json';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const res = await fresh(LIST); if (!res.ok) throw new Error('no file list');
    const files = await res.clone().json();
    const prev = (await caches.keys()).filter((k) => /^svenska-core-v\d+$/.test(k) && k !== CORE)
      .sort((x, y) => +y.split('-v')[1] - +x.split('-v')[1])[0];
    const old = prev ? await caches.open(prev) : null; let had = {};
    try { had = await (await old.match(LIST)).json(); } catch { /* first install */ }
    const cache = await caches.open(CORE);
    // all or nothing: if one file fails, the install fails, the old version stays and the next visit tries again
    await Promise.all(Object.entries(files).map(async ([u, hash]) => {
      let r = had[u] === hash && (await old.match(u));
      if (!r) { r = await fresh(u); if (!r.ok) throw new Error(u); }
      await cache.put(u, r);
    }));
    await cache.put(LIST, res);
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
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
    const saved = () => cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    const net = () => fetch(req, { cache: 'no-cache' });
    if (location.hostname === 'localhost') return net().catch(async () => (await saved()) || new Response('Offline', { status: 503 }));
    return (await saved()) || net().catch(() => new Response('Offline', { status: 503 }));
  })());
});
