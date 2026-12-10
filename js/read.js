// Reading room: library of graded texts (narrow reading: 3 levels per topic) and the reader.
import { loadData } from './core/data.js';
import { setManifest, unlock, stop } from './core/audio.js';
import { model, pKnown, noteReading, record, addTime } from './core/model.js';
import { getSettings } from './core/storage.js';
import { h, closePopup } from './core/ui.js';
import { t, applyI18n } from './i18n.js';
import { registerSW } from './pwa.js';
import { reader, questions, write } from './acts/reading.js';
import { fitOf } from './fit.js';

registerSW(); applyI18n();
const app = document.getElementById('app');
const TOPICS = {
  fika: ['Fika & small talk', 'Фика и болтовня'], jobb: ['Work', 'Работа'], myndigheter: ['Authorities', 'Ведомства'], skola: ['School', 'Школа'],
  vård: ['Health care', 'Здоровье'], boende: ['Housing', 'Жильё'], nyheter: ['News', 'Новости'], natur: ['Nature', 'Природа'],
  högtider: ['Holidays', 'Праздники'], språk: ['Learning languages', 'Изучение языков'],
};
(async () => {
  const D = await loadData(); setManifest(D.has);
  document.addEventListener('pointerdown', unlock, { once: true });
  const id = new URLSearchParams(location.search).get('t');
  if (id && D.T.has(id)) return readText(D, D.T.get(id));
  library(D);
})().catch((e) => { console.error(e); app.append(h('p', { class: 'err' }, String(e))); });

function library(D) {
  const m = model(); const ru = getSettings().ui === 'ru';
  const known = (l) => pKnown(D, 'l:' + l) >= 0.5;
  const byTopic = new Map();
  for (const x of D.texts) { if (!byTopic.has(x.topic)) byTopic.set(x.topic, []); byTopic.get(x.topic).push(x); }
  app.replaceChildren(h('h2', {}, t('library')), h('p', { class: 'muted' }, t('libraryNote')),
    h('div', { class: 'lib' }, [...byTopic].map(([topic, list]) => h('section', { class: 'topic' },
      h('h3', {}, TOPICS[topic] ? TOPICS[topic][ru ? 1 : 0] : topic),
      h('div', { class: 'levels' }, list.map((x) => {
        const f = m.placed ? fitOf(x, known) : null;
        return h('a', { class: 'textcard' + (m.read[x.id] ? ' read' : ''), href: `read.html?t=${encodeURIComponent(x.id)}` },
          h('span', { class: 'lvl' }, x.lv), h('b', { lang: 'sv' }, x.title), h('small', {}, ru ? x.title_ru : x.title_en),
          f ? h('span', { class: 'fit ' + f.key }, t(f.key)) : null, m.read[x.id] ? h('span', { class: 'done' }, '✓') : null);
      }))))));
}

async function readText(D, text) {
  const t0 = Date.now();
  const r = reader(D, text, { unknownHint: null });
  const back = h('a', { class: 'link', href: 'read.html' }, '← ' + t('library'));
  app.replaceChildren(back, r.el);
  const done = h('button', { class: 'btn primary' }, t('readDone'));
  app.append(h('div', { class: 'row end' }, done));
  await new Promise((res) => { done.onclick = res; });
  r.stopAudio(); closePopup(); done.parentElement.remove();
  noteReading(D, Object.keys(text.lem), r.tapped, text.id);
  for (const l of r.tapped) record(D, 'l:' + l, 0, { act: 'read', primary: false });
  const qbox = h('section', {}); app.append(qbox);
  const res = await questions(D, qbox, text);
  if (res.length) record(D, 't:' + text.id, res.reduce((a, b) => a + b, 0) / res.length, { act: 'read' });
  if (text.w) {
    const wbox = h('section', { class: 'task' }); app.append(h('h3', {}, t('writePrompt')), wbox);
    const out = await write({ D, root: wbox }, { prompt: text.w, text });
    for (const o of out) record(D, o.key, o.y, { act: o.act, primary: o.primary });
  }
  addTime(Math.min(1200, (Date.now() - t0) / 1000));
  app.append(h('div', { class: 'row center' }, h('a', { class: 'btn', href: 'read.html' }, '← ' + t('library')), h('a', { class: 'btn primary', href: './' }, t('backHome'))));
  stop();
}
