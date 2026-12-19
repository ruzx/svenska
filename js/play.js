// Session runner: asks the planner for the next task, runs the activity, records the answers.
import { loadData } from './core/data.js';
import { setManifest, unlock, sfx, stop } from './core/audio.js';
import { Planner, DUR } from './core/planner.js';
import { model, record, addTime, noteType, knownCount } from './core/model.js';
import { h, closePopup } from './core/ui.js';
import { t, applyI18n } from './i18n.js';
import { registerSW } from './pwa.js';
import { pathEl } from './path.js';
import { prefetchForNext } from './core/offline.js';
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
document.getElementById('exit').addEventListener('click', () => { finished = true; stop(); location.href = './'; });
let finished = false;

async function main() {
  app.replaceChildren(h('p', { class: 'muted center' }, t('loading')));
  const D = await loadData(); setManifest(D.has);
  document.addEventListener('pointerdown', unlock, { once: true });
  const q = new URLSearchParams(location.search);
  const only = q.get('only'); const minutes = +q.get('min') || undefined;
  const m = model(); const theta0 = m.theta; const P = new Planner(D, { minutes, only });
  if (P.placement) app.replaceChildren(h('div', { class: 'card note' }, h('b', {}, t('warmup')), h('p', {}, t('warmupNote'))));
  const t0 = Date.now(); let n = 0; const stats = { newW: 0, rev: 0, grammar: new Set(), types: new Set() };
  const budget = P.budget;
  if (P.placement) await new Promise((r) => setTimeout(r, 900));
  while (!finished) {
    const task = P.next(); if (!task) break;
    const run = ACTS[task.type]; if (!run) continue;
    const root = h('section', { class: 'task', 'data-type': task.type });
    app.replaceChildren(root); window.scrollTo(0, 0);
    const ts = Date.now();
    let res = [];
    try { res = await run({ D, root, planner: P }, task) || []; } catch (e) { console.error('activity failed', task.type, e); continue; }
    closePopup(); stop();
    const sec = Math.min(240, (Date.now() - ts) / 1000);
    addTime(sec); noteType(task.type); n++; stats.types.add(task.type);
    for (const r of res) {
      const had = !!m.items[r.key]?.card;
      record(D, r.key, r.y, { act: r.act || task.type, sentenceId: r.sentenceId, hinted: r.hinted, primary: r.primary, fast: sec < (DUR[task.type] || 20) * 0.7 });
      if (r.primary !== false && r.key.startsWith('l:') && had && r.y >= 0.5) stats.rev++;
      if (r.key.startsWith('g:') && D.G.has(r.key.slice(2)) && r.primary !== false) stats.grammar.add(r.key.slice(2));
    }
    if (task.type === 'intro') stats.newW++;
    const elapsed = (Date.now() - t0) / 1000;
    const frac = P.placement ? n / (n + P.remaining) : Math.max(elapsed / budget, n / (n + P.remaining));
    bar.style.width = Math.min(100, Math.round(frac * 100)) + '%';
    if (!P.placement && elapsed > budget * 1.08 && n >= 6) break;
  }
  P.finish();
  setTimeout(() => prefetchForNext(D), 1500);      // quietly fetch the clips for the next session
  summary(D, { theta0, minutes: Math.max(1, Math.round((Date.now() - t0) / 60000)), stats, placement: P.placement });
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
    pathEl(model().theta, { from: theta0, words: knownCount(D) }),
    h('div', { class: 'row center' }, h('a', { class: 'btn', href: './' }, t('backHome')), h('a', { class: 'btn primary', href: 'play.html' }, t('again')))));
}
main().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
