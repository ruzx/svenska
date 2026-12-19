// Offline audio: the audio cache (svenska-audio-v1, never deleted by SW updates), smart prefetch of the clips needed next,
// and the downloadable packs of the settings page.
import { model, pKnown } from './model.js';
import { Planner } from './planner.js';
import { clipUrl } from './audio.js';
import { store } from './storage.js';
import { h } from './ui.js';
import { t } from '../i18n.js';
import { fitOf } from '../fit.js';

export const AUDIO_CACHE = 'svenska-audio-v1';
const KB = { s: 11, t: 11, w: 6, p: 6 };       // average mp3 size per clip type
export const canCache = () => typeof caches !== 'undefined';
const slug = (w) => w.toLowerCase().replace(/å/g, 'aa').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/é/g, 'e').replace(/[^a-z0-9]+/g, '_');
let busy = false;   // one download job at a time per page

async function getOne(cache, u) {
  for (let a = 0; a < 2; a++) {     // retry once
    try { const r = await fetch(u); if (r.ok && r.status === 200) { await cache.put(u, r); return; } } catch { /* retry */ }
  }
  throw new Error('failed ' + u);
}
/** Fetch clips into the audio cache, skipping cached ones. onProgress(done, total, failed); stop() -> true to pause. */
export async function fetchAll(urls, { conc = 4, onProgress, stop } = {}) {
  const cache = await caches.open(AUDIO_CACHE);
  let i = 0, done = 0, failed = 0;
  const worker = async () => {
    while (!stop?.()) {
      const u = urls[i++]; if (u === undefined) return;
      try { if (!(await cache.match(u))) await getOne(cache, u); } catch { failed++; }
      done++; onProgress?.(done, urls.length, failed);
    }
  };
  await Promise.all(Array.from({ length: conc }, worker));
  return { done, failed, total: urls.length, stopped: !!stop?.() };
}

const urlFor = (D, f, id) => (D.has[f]?.has(id) ? clipUrl(f, id, D.has) : null);
/** Clip URLs of a settings pack. */
export function packUrls(D, pack) {
  const out = [];
  const all = (f) => { for (const id of D.has[f]) out.push(clipUrl(f, id, D.has)); };
  if (pack === 'texts') { all('t'); all('w'); all('p'); }
  else if (pack === 'all') all('s');
  else if (pack === 'near') {
    const th = model().theta;
    for (const s of D.sentences) if (Math.abs(s.b - th) < 0.8 && D.has.s.has(s.id)) out.push(clipUrl('s', s.id, D.has));
  }
  return out;
}
const mbOf = (urls) => { let kb = 0; for (const u of urls) kb += KB[u.match(/audio\/(\w)\//)?.[1]] || 10; return Math.max(1, Math.round(kb / 1024)); };

/** Clips of one planned task. */
function taskClips(D, task, add) {
  const sent = (s) => (s ? (s.tid ? add('t', s.tid) : add('s', s.id)) : 0);
  sent(task.sentence);
  if (task.lemma) add('w', task.lemma);
  if (task.text) task.text.s.forEach((_, i) => add('t', `${task.text.id}_${i}`));
  if (task.pair) { add('p', slug(task.pair.a)); add('p', slug(task.pair.b)); }
  if (task.sort) add('p', slug(task.sort.w));
}
/** Collect the clips for what comes next: due reviews, the next session (dry-run plan), best-fitting unread texts. */
export function nextClips(D) {
  const m = model(); const urls = new Set(); const now = Date.now();
  const add = (f, id) => { const u = id && urlFor(D, f, id); if (u) urls.add(u); };
  for (const [k, it] of Object.entries(m.items)) {
    if (!it.card || it.card.due >= now + 2 * 864e5) continue;
    if (k[0] === 'l') add('w', k.slice(2));
    if (it.sent) { const s = D.S.get(it.sent); if (s) add('s', s.id); }
  }
  if (m.placed) for (let k = 0; k < 2; k++) {       // two dry runs: the plan has some randomness
    try { const P = new Planner(D, { dryRun: true }); for (const task of P.queue) taskClips(D, task, add); } catch (e) { console.warn('prefetch plan', e); }
  }
  return urls;
}
let lastRun = 0;
/** Quietly download the clips needed next. Call after a session and on the home page. */
export async function prefetchForNext(D, { minGapMin = 0 } = {}) {
  try {
    if (!canCache() || busy || !navigator.onLine || navigator.connection?.saveData) return null;
    if (Date.now() - lastRun < minGapMin * 60000) return null;
    lastRun = Date.now();
    const urls = await unfetched([...nextClips(D), ...textClips(D)]);
    if (!urls.length) return { total: 0 };
    busy = true;
    try { return await fetchAll(urls.slice(0, 800), { conc: 4 }); } finally { busy = false; }
  } catch (e) { console.warn('prefetch', e); busy = false; return null; }
}
async function unfetched(urls) {
  const cache = await caches.open(AUDIO_CACHE); const out = [];
  for (const u of new Set(urls)) if (!(await cache.match(u))) out.push(u);
  return out;
}
function textClips(D) {
  const m = model(); const known = (l) => pKnown(D, 'l:' + l) >= 0.5; const out = [];
  if (!m.placed) return out;
  const list = D.texts.filter((x) => !m.read[x.id]).map((x) => ({ x, f: fitOf(x, known) })).sort((a, b) => Math.abs(a.f.c - 0.965) - Math.abs(b.f.c - 0.965)).slice(0, 3);
  for (const { x } of list) x.s.forEach((_, i) => { const u = urlFor(D, 't', `${x.id}_${i}`); if (u) out.push(u); });
  return out;
}

export async function cachedCount() { if (!canCache()) return 0; try { if (!(await caches.has(AUDIO_CACHE))) return 0; return (await (await caches.open(AUDIO_CACHE)).keys()).length; } catch { return 0; } }
export async function deleteOffline() { store.del('offpack'); if (canCache()) await caches.delete(AUDIO_CACHE); }
const fmtMB = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');

/** Settings → "Offline audio" panel. */
export function offlinePanel(D) {
  const PACKS = [['texts', 'offPackTexts'], ['near', 'offPackNear'], ['all', 'offPackAll']];
  const root = h('section', { class: 'panel', id: 'offline' });
  let job = null; let msg = '';
  const bar = h('div', { class: 'pbar', hidden: true }, h('div', {})); const prog = h('p', { class: 'muted small' });
  const info = h('p', { class: 'muted small' });
  const rows = h('div', {});
  async function refresh() {
    const n = await cachedCount(); let line = t('offCached', { n });
    try { const e = await navigator.storage?.estimate?.(); if (e) line += ' · ' + t('offStorage', { u: fmtMB(e.usage || 0), q: fmtMB(e.quota || 0) }); } catch { /* */ }
    if (store.get('offpersist')) line += ' · ' + t('offPersist');
    info.textContent = line; root.dataset.cached = n;
  }
  function draw() {
    const saved = store.get('offpack'); const off = !navigator.onLine;
    rows.replaceChildren(...PACKS.map(([id, k]) => {
      const urls = packUrls(D, id); const mine = job?.pack === id;
      const btn = mine && !job.paused
        ? h('button', { class: 'btn small', onclick: () => { job.paused = true; } }, t('offPause'))
        : h('button', { class: 'btn small primary', disabled: !!job && !job.paused || off, onclick: () => start(id) }, saved?.pack === id || (mine && job.paused) ? t('offResume') : t('offGet'));
      return h('div', { class: 'pack', 'data-pack': id }, h('span', {}, h('b', {}, t(k)), h('br', {}), h('small', { class: 'muted' }, t('offClips', { n: urls.length, mb: mbOf(urls) }))), btn,
        mine ? h('button', { class: 'btn small', onclick: () => { job.paused = true; job.cancel = true; } }, t('offCancel')) : null);
    }));
    bar.hidden = !job && !msg; prog.textContent = msg + (off ? ' ' + t('offOnline') : '');
  }
  async function start(pack) {
    if (busy || !canCache()) return;
    busy = true; job = { pack, paused: false };
    store.set('offpack', { pack });
    if (!store.get('offpersist')) { try { if (await navigator.storage?.persist?.()) store.set('offpersist', 1); } catch { /* */ } }
    const urls = packUrls(D, pack); msg = ''; draw();
    const r = await fetchAll(urls, { conc: 6, stop: () => job.paused, onProgress: (d, n, f) => {
      bar.hidden = false; bar.firstChild.style.width = Math.round((100 * d) / n) + '%'; prog.textContent = t('offProgress', { d, n }) + (f ? ' · ' + t('offFailed', { n: f }) : '');
    } });
    const cancelled = job.cancel; busy = false; job = null;
    if (r.stopped && !cancelled) msg = prog.textContent;
    else { store.del('offpack'); msg = cancelled ? '' : (r.failed ? t('offFailed', { n: r.failed }) : t('offDone')); if (!cancelled) bar.firstChild.style.width = '100%'; }
    if (cancelled) bar.firstChild.style.width = '0%';
    root.dataset.state = r.stopped ? 'paused' : 'done'; draw(); prog.textContent = msg; refresh();
  }
  root.append(h('h3', {}, t('offAudio')), h('p', { class: 'muted small' }, t('offIntro')), rows, bar, prog, info,
    h('div', { class: 'row wrap' }, h('button', { class: 'btn danger small', id: 'offdel', onclick: async () => { if (confirm(t('offDeleteConfirm'))) { if (job) job.paused = job.cancel = true; await deleteOffline(); msg = ''; bar.hidden = true; draw(); refresh(); } } }, '🗑 ' + t('offDelete'))),
    h('p', { class: 'muted small' }, t('offSafari')));
  window.addEventListener('online', draw); window.addEventListener('offline', draw);
  draw(); refresh();
  return root;
}
