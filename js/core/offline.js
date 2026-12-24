// Offline audio: the audio cache (svenska-audio-v1, never deleted by SW updates), smart prefetch of the clips needed next,
// and the downloadable packs of the settings page.
import { model, pKnown } from './model.js';
import { Planner } from './planner.js';
import { clipUrl } from './audio.js';
import { store } from './storage.js';
import { h } from './ui.js';
import { t } from '../i18n.js';
import { fitOf } from '../fit.js';
import { loadEnglish, packUrl } from '../listen/clips.js';

export const AUDIO_CACHE = 'svenska-audio-v1';
const KB = { s: 11, t: 11, w: 6, p: 6 };       // average mp3 size per clip type
export const canCache = () => typeof caches !== 'undefined';
export const slug = (w) => w.toLowerCase().replace(/å/g, 'aa').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/é/g, 'e').replace(/[^a-z0-9]+/g, '_');
let busy = false;   // one download job at a time per page
/** 'wifi' | 'mobile' | '' = the browser does not say (Safari, Firefox, computers; Chrome on Android does). */
export const network = () => ({ wifi: 'wifi', ethernet: 'wifi', cellular: 'mobile', bluetooth: 'mobile', wimax: 'mobile' }[navigator.connection?.type] || '');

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
  else if (pack === 'en') return D.en ? D.en.packs.map((_, i) => packUrl(i)) : [];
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
/** Quietly download the clips needed next. Call after a session and on the home page.
 *  D: the data, or a function that loads it (only called when there is something to do). */
export async function prefetchForNext(D, { minGapMin = 0 } = {}) {
  try {
    if (!canCache() || busy || !navigator.onLine || navigator.connection?.saveData || network() === 'mobile') return null;
    if (Math.abs(Date.now() - store.get('prefetchAt', 0)) < minGapMin * 60000) return null;
    store.set('prefetchAt', Date.now());
    if (typeof D === 'function') D = await D();
    const urls = await unfetched([...nextClips(D), ...textClips(D)]);
    if (!urls.length) return { total: 0 };
    busy = true;
    try { return await fetchAll(urls.slice(0, 800), { conc: 4 }); } finally { busy = false; }
  } catch (e) { console.warn('prefetch', e); busy = false; return null; }
}
async function unfetched(urls) {
  const cache = await caches.open(AUDIO_CACHE); const have = new Set((await cache.keys()).map((r) => r.url));
  return [...new Set(urls)].filter((u) => !have.has(new URL(u, location.href).href));
}
// ---- Automatic download on Wi-Fi (Settings → Offline audio): '' | 'level' | 'all'. Runs while the app is open, stops as soon as
// the phone leaves Wi-Fi, goes on at the next visit.
export const AUTO = { level: ['texts', 'en', 'near'], all: ['texts', 'en', 'near', 'all'] };
const autoUrls = (D, what) => [...new Set((AUTO[what] || []).flatMap((p) => packUrls(D, p)))];
let auto = null; let autoStop = false;
export function autoDownload(D, onProgress) {
  const what = store.get('autoAudio', ''); if (auto) return auto;
  if (!what || !canCache() || network() !== 'wifi' || !navigator.onLine || Date.now() - store.get('autoDone', 0) < 12 * 36e5) return Promise.resolve(null);
  autoStop = false;
  return (auto = (async () => {
    while (busy) await new Promise((ok) => setTimeout(ok, 500));             // the small prefetch first
    if (autoStop) return null;
    busy = true;
    try {
      if (typeof D === 'function') D = await D();
      D.en ??= await loadEnglish().catch(() => null);
      const all = autoUrls(D, what); const urls = await unfetched(all); const have = all.length - urls.length;
      const r = await fetchAll(urls, { conc: 4, stop: () => autoStop || network() !== 'wifi' || store.get('autoAudio', '') !== what, onProgress: (d) => onProgress?.(have + d, all.length) });
      if (!r.stopped && !r.failed) store.set('autoDone', Date.now());
      return r;
    } catch (e) { console.warn('auto download', e); return null; } finally { busy = false; auto = null; }
  })());
}
/** Pages other than Settings: the small prefetch, then the automatic download, also when the phone joins Wi-Fi later. */
export async function fetchQuietly(D, opt) {
  navigator.connection?.addEventListener?.('change', () => autoDownload(D));
  await prefetchForNext(D, opt); autoDownload(D);
}
function textClips(D) {
  const m = model(); const known = (l) => pKnown(D, 'l:' + l) >= 0.5; const out = [];
  if (!m.placed) return out;
  const list = D.texts.filter((x) => !m.read[x.id]).map((x) => ({ x, f: fitOf(x, known) })).sort((a, b) => Math.abs(a.f.c - 0.965) - Math.abs(b.f.c - 0.965)).slice(0, 3);
  for (const { x } of list) x.s.forEach((_, i) => { const u = urlFor(D, 't', `${x.id}_${i}`); if (u) out.push(u); });
  return out;
}

export async function cachedCount() { if (!canCache()) return 0; try { if (!(await caches.has(AUDIO_CACHE))) return 0; return (await (await caches.open(AUDIO_CACHE)).keys()).length; } catch { return 0; } }
export async function deleteOffline() { store.del('offpack'); store.del('autoDone'); store.del('autoAudio'); autoStop = true; await auto; if (canCache()) await caches.delete(AUDIO_CACHE); }
const fmtMB = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');

/** Settings → "Offline audio" panel. */
export function offlinePanel(D) {
  const PACKS = [['texts', 'offPackTexts'], ['near', 'offPackNear'], ['all', 'offPackAll'], ...(D.en ? [['en', 'offPackEn']] : [])];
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
      return h('div', { class: 'pack', 'data-pack': id }, h('span', {}, h('b', {}, t(k)), h('br', {}), h('small', { class: 'muted' }, t('offClips', { n: urls.length, mb: id === 'en' ? Math.round(D.en.packs.reduce((s, p) => s + p.b, 0) / 1e6) : mbOf(urls) }))), btn,
        mine ? h('button', { class: 'btn small', onclick: () => { job.paused = true; job.cancel = true; } }, t('offCancel')) : null);
    }));
    bar.hidden = !job && !msg; prog.textContent = msg + (off ? ' ' + t('offOnline') : '');
  }
  async function start(pack) {
    if (auto) { autoStop = true; await auto; }        // a tap on Download goes first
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
  const sizeOf = (what) => Math.round((mbOf(autoUrls(D, what).filter((u) => !u.includes('/audio/en/'))) + (D.en?.packs.reduce((s, p) => s + p.b, 0) || 0) / 1e6) / 5) * 5;
  const autoNote = h('p', { class: 'muted small', id: 'autonote' });
  const autoSel = h('select', { id: 'autoaudio', disabled: !network(), onchange: (e) => { store.set('autoAudio', e.target.value); store.del('autoDone'); runAuto(); } },
    [['', t('autoOff')], ['level', t('autoLevel', { mb: sizeOf('level') })], ['all', t('autoAll', { mb: sizeOf('all') })]].map(([v, l]) => h('option', { value: v, selected: store.get('autoAudio', '') === v }, l)));
  async function runAuto() {
    const net = network(); const on = store.get('autoAudio', '');
    autoSel.value = on; autoSel.disabled = !net;
    if (!net) { autoNote.textContent = t('autoUnknown'); return; }
    if (!on) { autoNote.textContent = t('autoHow'); return; }
    if (net === 'mobile') { autoNote.textContent = t('autoWait'); return; }
    autoNote.textContent = t('autoHow');
    const r = await autoDownload(D, (d, n) => { autoNote.textContent = t('autoRun') + ' ' + t('offProgress', { d, n }); });
    if (store.get('autoAudio', '') !== on) return runAuto();                 // changed while it was running
    if (store.get('autoDone', 0)) autoNote.textContent = t('autoReady');
    else autoNote.textContent = network() === 'mobile' ? t('autoWait') : r?.failed ? t('offFailed', { n: r.failed }) : t('autoHow');
    refresh(); return undefined;
  }
  navigator.connection?.addEventListener?.('change', () => runAuto());
  root.append(h('h3', {}, t('offAudio')), h('p', { class: 'muted small' }, t('offIntro')), h('label', { class: 'field' }, h('span', {}, t('autoTitle')), autoSel), autoNote, rows, bar, prog, info,
    h('div', { class: 'row wrap' }, h('button', { class: 'btn danger small', id: 'offdel', onclick: async () => { if (confirm(t('offDeleteConfirm'))) { if (job) job.paused = job.cancel = true; await deleteOffline(); msg = ''; bar.hidden = true; draw(); refresh(); runAuto(); } } }, '🗑 ' + t('offDelete'))),
    h('p', { class: 'muted small' }, t('offSafari')));
  window.addEventListener('online', draw); window.addEventListener('offline', draw);
  draw(); refresh(); runAuto();
  return root;
}
