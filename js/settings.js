// Settings & progress page.
import { loadData } from './core/data.js';
import { model, pKnown, knownCount, resetModel, importModel, save } from './core/model.js';
import { getSettings, saveSettings, store, today } from './core/storage.js';
import { svVoices, say, unlock, setManifest, sfx } from './core/audio.js';
import { h } from './core/ui.js';
import { t, applyI18n } from './i18n.js';
import { registerSW } from './pwa.js';
import { pathEl } from './path.js';
import { offlinePanel } from './core/offline.js';
import { loadEnglish } from './listen/clips.js';
import { importKnown, removeKnown, knownInfo } from './core/known.js';

registerSW(); applyI18n();
const app = document.getElementById('app');
const TYPES = [['meaning', 'tMeaning'], ['cloze', 'tCloze'], ['clozeType', 'tClozeType'], ['recall', 'tRecall'], ['form', 'tForm'], ['reorder', 'tReorder'],
  ['translate', 'tTranslate'], ['chunk', 'tChunk'], ['listen', 'tListen'], ['dictation', 'tDictation'], ['shadow', 'tShadow'], ['pairs', 'tPairs'], ['write', 'tWrite']];

(async () => {
  const D = await loadData(); setManifest(D.has);
  D.en = await loadEnglish().catch(() => null);
  document.addEventListener('pointerdown', unlock, { once: true });
  render(D);
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => render(D);
})().catch((e) => { console.error(e); app.append(h('p', { class: 'err' }, String(e))); });

function sel(label, key, options, onchange) {
  const st = getSettings();
  const s = h('select', { onchange: (e) => { const v = e.target.value; saveSettings({ [key]: isNaN(+v) || v === '' ? v : +v }); onchange?.(); } },
    options.map(([v, l]) => h('option', { value: v, selected: String(st[key]) === String(v) }, l)));
  return h('label', { class: 'field' }, h('span', {}, label), s);
}
let offline = null;
function render(D) {
  const m = model(); const st = getSettings(); const ru = st.ui === 'ru';
  const voices = svVoices();
  // words by stage
  const stages = [0, 0, 0, 0, 0];
  for (const x of D.lex) { const it = m.items['l:' + x.id]; if (it) stages[Math.min(4, it.st || 0)]++; }
  const total = D.lex.length;
  const stageBar = (n, cls, label) => h('div', { class: 'sbar' }, h('span', { class: 'sl' }, label), h('div', { class: 'strack' }, h('div', { class: 'sfill ' + cls, style: `width:${Math.round((100 * n) / total)}%` })), h('span', { class: 'sn' }, n));
  // grammar
  const g = D.grammar.map((gp) => {
    const it = m.items['g:' + gp.id]; const p = pKnown(D, 'g:' + gp.id);
    const lab = !it || !it.n ? 'gNew' : p >= 0.85 && it.n >= 4 ? 'gSolid' : 'gLearning';
    return h('li', { class: 'gp ' + lab }, h('span', {}, ru ? gp.ru : gp.en), h('span', { class: 'lvl' }, gp.level), h('span', { class: 'gl' }, t(lab)));
  });
  // last 14 days
  const days = []; const d = new Date();
  for (let i = 13; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); const k = today(x); days.push([k, Math.round((m.log[k]?.sec || 0) / 60)]); }
  const max = Math.max(10, ...days.map(([, v]) => v));
  offline ??= offlinePanel(D);   // built once: a running download survives re-renders
  app.replaceChildren(
    m.placed ? pathEl(m.theta, { words: knownCount(D) }) : null,
    h('section', { class: 'panel' }, h('h3', {}, t('yourWords')),
      stageBar(stages[1], 'seen', t('stSeen')), stageBar(stages[2], 'rec', t('stRec')), stageBar(stages[3], 'recall', t('stRecall')), stageBar(stages[4], 'prod', t('stProd'))),
    h('section', { class: 'panel' }, h('h3', {}, t('history')),
      h('div', { class: 'hist' }, days.map(([k, v]) => h('div', { class: 'hcol', title: `${k}: ${v} min` }, h('div', { class: 'hbar', style: `height:${Math.round((100 * v) / max)}%` }), h('small', {}, k.slice(8)))))),
    h('section', { class: 'panel' }, h('h3', {}, t('grammarPts')), h('ul', { class: 'glist' }, g)),
    h('section', { class: 'panel' }, h('h3', {}, t('focus')),
      h('div', { class: 'row wrap' }, TYPES.map(([ty, k]) => h('a', { class: 'chip', href: `play.html?only=${ty}&min=8` }, t(k))))),
    h('section', { class: 'panel' }, h('h3', {}, t('settings')),
      sel(t('uiLang'), 'ui', [['en', 'English'], ['ru', 'Русский']], () => location.reload()),
      sel(t('glossLang'), 'gloss', [['en', 'English'], ['ru', 'Русский']], () => render(D)),
      sel(t('sessionLen'), 'minutes', [[10, '10 min'], [15, '15 min'], [20, '20 min']]),
      sel(t('voiceRate'), 'rate', [[0.75, '0.75×'], [0.9, '0.9×'], [1, '1×'], [1.1, '1.1×']]),
      sel(t('audioSrc'), 'audio', [['auto', t('audioAuto')], ['browser', t('audioBrowser')]]),
      voices.length ? h('div', { class: 'row' }, sel(t('browserVoice'), 'voice', [['', '—'], ...voices.map((v) => [v.name, v.name])]),
        h('button', { class: 'btn', onclick: () => say('Hej! Hur mår du idag? Ska vi ta en fika?', null) }, '🔊 ' + t('testVoice')))
        : h('p', { class: 'muted small' }, t('noSvVoice')),
      h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: st.autoplay, onchange: (e) => saveSettings({ autoplay: e.target.checked }) }), h('span', {}, t('autoplay'))),
      h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: st.autoNext, onchange: (e) => saveSettings({ autoNext: e.target.checked }) }), h('span', {}, t('autoNext'))),
      h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: st.fx, onchange: (e) => { saveSettings({ fx: e.target.checked }); sfx.ask(); } }), h('span', {}, t('fxSetting'))),
      h('p', { class: 'muted small' }, `Audio clips: ${D.has.s.size + D.has.t.size} sentences, ${D.has.w.size} words.`)),
    knownPanel(D),
    offline,
    h('section', { class: 'panel' },
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: exportP }, '⬇ ' + t('exportP')),
        h('label', { class: 'btn' }, '⬆ ' + t('importP'), h('input', { type: 'file', accept: '.json', hidden: true, onchange: importP })),
        h('button', { class: 'btn', onclick: () => { const mm = model(); mm.placed = false; save(); location.href = 'play.html'; } }, t('redoPlacement')),
        h('button', { class: 'btn danger', onclick: () => { if (confirm(t('resetConfirm'))) { resetModel(); location.href = './'; } } }, t('resetP'))),
      h('details', { class: 'credits' }, h('summary', {}, t('about')),
        h('ul', {},
          h('li', {}, 'Word frequencies: wordfreq (Robyn Speer), CC BY-SA 4.0; optional CEFR levels: Swedish Kelly list (Volodina & Johansson Kokkinakis, Språkbanken Text), CC BY 4.0.'),
          h('li', {}, 'Optional extra sentences: Tatoeba (tatoeba.org), CC BY 2.0 FR; optional glosses: Folkets lexikon (KTH), CC BY-SA 2.5.'),
          h('li', {}, 'Sentences, texts and glosses written for this site: CC BY-SA 4.0. Voice clips: Piper (sv_SE NST voice) / Supertonic, generated offline.'),
          h('li', {}, 'Method: lexical coverage (Hu & Nation 2000; Nation 2006), FSRS spaced repetition, retrieval practice, narrow reading, shadowing — see README.md.')))),
  );
}
/** Words I already know: a list from elsewhere (AnkiMorphs "known morphs" .csv, or one word per line) */
function knownPanel(D) {
  const k = knownInfo(); const out = h('p', { class: 'small', id: 'knownInfo' }, k ? t('knownHave', { n: k.lemmas, f: k.forms, name: k.name || '', d: new Date(k.at).toLocaleDateString() }) : t('knownNone'));
  const pick = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const r = importKnown(D, await f.text(), f.name); alert(t('knownDone', { n: r.lemmas, f: r.forms })); render(D); } catch (err) { alert(String(err)); }
  };
  return h('section', { class: 'panel', id: 'known' }, h('h3', {}, t('knownH')), h('p', { class: 'muted small' }, t('knownD')), out,
    h('div', { class: 'row wrap' }, h('label', { class: 'btn' }, '⬆ ' + t('knownImport'), h('input', { type: 'file', id: 'knownFile', accept: '.csv,.txt', hidden: true, onchange: pick })),
      k ? h('button', { class: 'btn', id: 'knownRemove', onclick: () => { if (confirm(t('knownRemove') + '?')) { removeKnown(); render(D); } } }, t('knownRemove')) : null));
}
function exportP() {
  const data = { model: model(), settings: getSettings(), exported: new Date().toISOString(), app: 'svenska' };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `svenska-progress-${today()}.json`; a.click();
}
async function importP(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.model) importModel(data.model);
    if (data.settings) store.set('settings', data.settings);
    alert(t('imported')); location.reload();
  } catch (err) { alert(String(err)); }
}
