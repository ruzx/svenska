// Reading (graded texts with tap-to-translate and audio, comprehension questions) and short writing.
import { h, sentenceEl, choices, markChoices, feedback, nextBtn, textInput, swedishKeys, shuffle, L1 } from '../core/ui.js';
import { lint, words } from '../core/check.js';
import { say, stop, sfx } from '../core/audio.js';
import { noteReading } from '../core/model.js';
import { getSettings } from '../core/storage.js';
import { t } from '../i18n.js';
import { head } from './common.js';

/** Text sentences as sentence objects (id, tid for audio). */
export function textSentences(text) {
  return text.s.map((s, i) => ({ ...s, id: `${text.id}_${i}`, tid: `${text.id}_${i}` }));
}
/** The reading view. Returns {el, tapped:Set, done:Promise}. */
export function reader(D, text, { unknownHint } = {}) {
  const tapped = new Set(); const ss = textSentences(text);
  const ru = getSettings().gloss === 'ru';
  let playing = false;
  const playAll = h('button', { class: 'btn' }, '▶ ' + t('playAll'));
  playAll.onclick = async () => {
    if (playing) { playing = false; stop(); playAll.textContent = '▶ ' + t('playAll'); return; }
    playing = true; playAll.textContent = '■ ' + t('stop');
    for (const [i, s] of ss.entries()) {
      if (!playing) break;
      const row = el.querySelectorAll('.tsent')[i]; row?.classList.add('now'); row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await say(s.sv, { f: 't', id: s.tid });
      row?.classList.remove('now');
    }
    playing = false; playAll.textContent = '▶ ' + t('playAll');
  };
  const el = h('article', { class: 'reader' },
    h('header', {}, h('h2', { lang: 'sv' }, text.title), h('p', { class: 'muted' }, ru ? text.title_ru : text.title_en),
      h('div', { class: 'row' }, playAll, h('span', { class: 'muted small' }, t('tapWord')))),
    ...ss.map((s) => {
      const tr = h('p', { class: 'tr', hidden: true }, L1(s));
      return h('div', { class: 'tsent' },
        h('button', { class: 'speak small', title: t('listen'), onclick: () => say(s.sv, { f: 't', id: s.tid }) }, '🔊'),
        h('div', { class: 'tbody' }, sentenceEl(D, s, { sid: s.id, tapped, unknownHint }), tr),
        h('button', { class: 'icon small', title: t('translation'), onclick: () => { tr.hidden = !tr.hidden; } }, '⇄'));
    }));
  return { el, tapped, stopAudio: () => { playing = false; stop(); } };
}
/** Comprehension questions; returns array of 0/1. */
export async function questions(D, root, text) {
  const res = [];
  if (!text.q.length) return res;
  root.append(h('h3', {}, t('questions')));
  for (const q of text.q) {
    const box = h('div', { class: 'q' }, h('p', { class: 'qtext', lang: 'sv' }, q.q));
    root.append(box);
    const opts = shuffle([q.a, ...q.d]);
    const { i, box: ob } = await choices(box, opts, { lang: 'sv', correct: opts.indexOf(q.a) });
    const c = opts.indexOf(q.a); markChoices(ob, i, c); (i === c ? sfx.correct : sfx.soft)();
    res.push(i === c ? 1 : 0);
  }
  return res;
}

/** In-session reading. */
export async function read(ctx, task) {
  const { D, root } = ctx; const text = task.text;
  head(root, 'tRead', t('readQ'));
  const r = reader(D, text, { unknownHint: task.unknown });
  root.append(r.el);
  await nextBtn(root, t('readDone'), { auto: false, dock: false });
  r.stopAudio();
  root.querySelector('.row.end:last-child')?.remove();
  noteReading(D, Object.keys(text.lem), r.tapped, text.id);
  const res = await questions(D, root, text);
  const y = res.length ? res.reduce((a, b) => a + b, 0) / res.length : 1;
  feedback(root, { ok: y >= 0.66, partial: y > 0 && y < 0.66, title: `${res.filter(Boolean).length} / ${res.length}` });
  await nextBtn(root);
  return [{ key: 't:' + text.id, y, act: 'read' }, ...[...r.tapped].map((l) => ({ key: 'l:' + l, y: 0, act: 'read', primary: false }))];
}

const GENERAL = [
  { q: 'Vad gjorde du i helgen?', a: 'I helgen var jag hemma med familjen. På lördagen gick vi en lång promenad i skogen.' },
  { q: 'Beskriv en vanlig dag på ditt jobb eller i din vardag.', a: 'Jag börjar klockan åtta. Först läser jag mejl och sedan har vi ett möte.' },
  { q: 'Vad tycker du om att bo i Sverige? Ge ett exempel.', a: 'Jag trivs bra, eftersom naturen är vacker. Men på vintern saknar jag solen.' },
  { q: 'Vad ska du göra nästa sommar?', a: 'Nästa sommar ska vi hyra en stuga vid en sjö. Vi ska bada och plocka bär.' },
  { q: 'Berätta om en person som har hjälpt dig.', a: 'Min granne har hjälpt mig mycket. Hon rättar min svenska och bjuder ofta på kaffe.' },
  { q: 'Vad är svårast med svenska för dig, och vad gör du åt det?', a: 'Det svåraste är att prata snabbt. Därför försöker jag prata med kollegorna varje dag.' },
  { q: 'Skriv ett kort mejl till din chef: du är sjuk idag.', a: 'Hej! Jag är tyvärr sjuk idag och stannar hemma. Jag hoppas att jag kan komma imorgon. Hälsningar, Anna' },
  { q: 'Skriv en kort lapp till en granne om tvättstugan.', a: 'Hej! Jag tror att du har tagit min tid i tvättstugan. Kan vi prata om det? Hälsningar från trean.' },
];
/** Short writing with automatic checks + model answer + self-assessment. */
export async function write(ctx, task) {
  const { D, root } = ctx;
  const p = task.prompt || GENERAL[Math.floor(Math.random() * GENERAL.length)];
  head(root, 'tWrite', t('writeQ'));
  const inp = textInput({ multiline: true }); inp.rows = 4;
  root.append(h('div', { class: 'card' }, h('p', { class: 'big2', lang: 'sv' }, p.q), task.text ? h('p', { class: 'muted' }, `${t('topicFor')}: ${task.text.title}`) : null), inp, swedishKeys(inp));
  inp.focus();
  const btns = h('div', { class: 'row end' });
  const val = await new Promise((done) => {
    btns.append(h('button', { class: 'btn', onclick: () => done('') }, t('skip')), h('button', { class: 'btn primary', onclick: () => done(inp.value) }, t('checkText')));
    root.append(btns);
  });
  btns.remove(); inp.disabled = true;
  if (!val.trim()) return [];
  const notes = lint(D, val);
  feedback(root, { ok: !notes.length, partial: !!notes.length, title: notes.length ? t('almost') : t('correct'), notes: notes.length ? notes : [t('lintNone')],
    extra: h('div', { class: 'model' }, h('b', {}, t('modelAnswer') + ': '), h('span', { lang: 'sv' }, p.a), ' ', h('button', { class: 'speak small', onclick: () => say(p.a, null) }, '🔊')) });
  root.append(h('p', { class: 'muted center' }, t('selfRate')));
  const { i } = await choices(root, [t('wroteWell'), t('wroteOk'), t('wroteHard')]);
  const y = [1, 0.7, 0.3][i];
  const out = [{ key: 'w:writing', y, act: 'write' }];
  const map = { lintInversion: 'inversion', lintBiff: 'subclause', lintEtt: 'gender', lintEn: 'gender', lintAdj: 'adj_agree' };
  const flagged = new Set();
  for (const [k, g] of Object.entries(map)) if (notes.some((n) => n.startsWith(t(k, { w: '' }).slice(0, 12)))) flagged.add(g);
  for (const g of flagged) out.push({ key: 'g:' + g, y: 0, act: 'write', primary: false });
  // the words the learner produced correctly count as "used"
  for (const w of new Set(words(val))) for (const c of (D.F.get(w) || []).slice(0, 1)) out.push({ key: 'l:' + c.id, y: 1, act: 'write', primary: false });
  return out;
}
