// Session runner: asks the planner for the next task, runs the activity, records the answers.
import { loadData } from './core/data.js';
import { setManifest, unlock, sfx, stop } from './core/audio.js';
import { Planner, DUR } from './core/planner.js';
import { model, record, addTime, noteType, knownCount } from './core/model.js';
import { h, closePopup, startTask, peeked } from './core/ui.js';
import { gloss } from './core/data.js';
import { getSettings } from './core/storage.js';
import { t, applyI18n } from './i18n.js';
import { registerSW } from './pwa.js';
import { pathEl } from './path.js';
import { fetchQuietly } from './core/offline.js';
import * as vocab from './acts/vocab.js';
import * as gram from './acts/grammar.js';
import * as lis from './acts/listening.js';
import * as rd from './acts/reading.js';

const ACTS = { intro: vocab.intro, meaning: vocab.meaning, cloze: vocab.cloze, clozeType: vocab.clozeType, recall: vocab.recall, chunk: vocab.chunk,
  form: gram.form, reorder: gram.reorder, translate: gram.translate, listen: lis.listen, dictation: lis.dictation, shadow: lis.shadow, pairs: lis.pairs,
  read: rd.read, write: rd.write };

registerSW(); applyI18n();
const app = document.getElementById('app');
const bar = document.getElementById('bar');
let finished = false; let quit = null; let answers = 0;
const quitted = new Promise((r) => { quit = r; });
document.getElementById('exit').addEventListener('click', () => {
  if (finished) { location.href = './'; return; }
  finished = true; stop();
  const nb = app.querySelector('.task .fb') && app.querySelector('.task .next');
  if (nb) { answers++; nb.click(); }                    // already answered: keep that answer
  else if (!answers) { location.href = './'; return; }
  setTimeout(() => quit(null), nb ? 50 : 0);            // then show what this session did
});
// R = hear it again
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'r' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
  app.querySelector('.task .speak')?.click();
});

async function main() {
  app.replaceChildren(h('p', { class: 'muted center' }, t('loading')));
  const D = await loadData(); setManifest(D.has);
  document.addEventListener('pointerdown', unlock, { once: true });
  const q = new URLSearchParams(location.search);
  const only = q.get('only'); const minutes = +q.get('min') || undefined;
  const m = model(); const theta0 = m.theta; const P = new Planner(D, { minutes, only });
  if (P.placement) app.replaceChildren(h('div', { class: 'card note' }, h('b', {}, t('warmup')), h('p', {}, t('warmupNote'))));
  const t0 = Date.now(); let n = 0; const stats = { newW: 0, rev: 0, grammar: new Set(), types: new Set(), strong: new Map(), weak: new Map() };
  const budget = P.budget;
  if (P.placement) await new Promise((r) => setTimeout(r, 900));
  while (!finished) {
    const task = P.next(); if (!task) break;
    const run = ACTS[task.type]; if (!run) continue;
    const root = h('section', { class: 'task', 'data-type': task.type });
    app.replaceChildren(root); window.scrollTo(0, 0);
    const ts = Date.now(); startTask();
    let res = [];
    try { res = await Promise.race([run({ D, root, planner: P }, task), quitted]); } catch (e) { console.error('activity failed', task.type, e); continue; }
    if (!res) break;            // Finish was pressed in the middle of a task
    closePopup(); stop(); answers++;
    const sec = Math.min(240, (Date.now() - ts) / 1000);
    addTime(sec); noteType(task.type); n++; stats.types.add(task.type);
    let missed = false;
    for (const r of res) {
      const old = m.items[r.key]; const had = !!old?.card; const s0 = old?.card?.s || 0; const st0 = old?.st || 0;
      // looked the asked word up before answering: it was not remembered yet, so it comes back soon
      if (r.primary !== false && r.key[0] === 'l' && peeked.has(r.key.slice(2)) && task.type !== 'intro') r.y = Math.min(r.y, 0.4);
      record(D, r.key, r.y, { act: r.act || task.type, sentenceId: r.sentenceId, hinted: r.hinted, primary: r.primary, claimed: task.claimed, fast: sec < (DUR[task.type] || 20) * 0.7 });
      if (r.primary !== false && r.key.startsWith('l:') && had && r.y >= 0.5) stats.rev++;
      if (r.primary !== false && r.key === task.key && r.y < 0.5) missed = true;
      if (r.primary !== false && r.key[0] === 'l' && r.act !== 'intro') {
        const it = m.items[r.key]; const id = r.key.slice(2);
        if (r.y < 0.5) { stats.weak.set(id, 1); stats.strong.delete(id); }
        else { stats.weak.delete(id); if (it.st > st0 || (it.card?.s || 0) > s0) stats.strong.set(id, it.card?.due); }
      }
      if (r.key.startsWith('g:') && D.G.has(r.key.slice(2)) && r.primary !== false) stats.grammar.add(r.key.slice(2));
    }
    if (task.type === 'intro' && res.length) stats.newW++;
    if (missed) P.retry(task);
    const elapsed = (Date.now() - t0) / 1000;
    const frac = P.placement ? n / (n + P.remaining) : Math.max(elapsed / budget, n / (n + P.remaining));
    bar.style.width = Math.min(100, Math.round(frac * 100)) + '%';
    if (!P.placement && elapsed > budget * 1.08 && n >= 6) break;
  }
  P.finish(!finished); finished = true; stop(); closePopup();
  setTimeout(() => fetchQuietly(D), 1500);      // quietly fetch the clips for the next session
  summary(D, { theta0, minutes: Math.max(1, Math.round((Date.now() - t0) / 60000)), stats, placement: P.placement });
}
/** Words this session made stronger (with the time until they are asked again) and words that return soon. */
function strongerCard(D, stats) {
  const lang = getSettings().gloss;
  const chip = (id, extra) => { const x = D.L.get(id); return x ? h('li', {}, h('b', { lang: 'sv' }, x.p === 'n' && x.g ? `${x.g} ${x.l}` : x.l), ' ', h('span', { class: 'muted' }, gloss(D, x, lang)), extra ? h('small', {}, extra) : null) : null; };
  const strong = [...stats.strong].sort((a, b) => b[1] - a[1]); const weak = [...stats.weak.keys()];
  if (!strong.length && !weak.length) return null;
  const days = (due) => t('backIn', { n: Math.max(1, Math.round((due - Date.now()) / 864e5)) });
  const list = (a) => h('ul', { class: 'wlist' }, a);
  const rows = strong.map(([id, due]) => chip(id, due ? days(due) : null));
  return h('div', { class: 'card stronger' },
    strong.length ? [h('h3', {}, '💪 ' + t('stronger')), list(rows.slice(0, 6)), rows.length > 6 ? h('details', {}, h('summary', {}, t('showAll', { n: rows.length })), list(rows.slice(6))) : null] : null,
    weak.length ? [h('h3', {}, '🔁 ' + t('comingBack')), list(weak.map((id) => chip(id)))] : null);
}
function summary(D, { theta0, minutes, stats }) {
  sfx.done(); bar.style.width = '100%';
  const ru = document.documentElement.lang === 'ru';
  const gnames = [...stats.grammar].slice(0, 3).map((g) => (ru ? D.G.get(g).ru : D.G.get(g).en)).join(', ');
  app.replaceChildren(h('section', { class: 'summary' },
    h('h2', {}, '🎉 ' + t('sessionDone')),
    h('ul', { class: 'stats' },
      h('li', {}, '⏱ ' + t('summaryTime', { n: minutes })),
      stats.newW ? h('li', {}, '🌱 ' + t('summaryNew', { n: stats.newW })) : null,
      stats.rev ? h('li', {}, '💪 ' + t('summaryReviewed', { n: stats.rev })) : null,
      gnames ? h('li', {}, '🧩 ' + t('summaryGrammar', { s: gnames })) : null),
    strongerCard(D, stats),
    pathEl(model().theta, { from: theta0, words: knownCount(D) }),
    h('div', { class: 'row center' }, h('a', { class: 'btn', href: './' }, t('backHome')), h('a', { class: 'btn primary', href: 'play.html' }, t('again')))));
}
main().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
