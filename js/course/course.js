// Course page: lessons after the Assimil method (hear, read, speak along, exercises; days later say it yourself) and grammar by ear.
// Content: data/course.json, made by tools/build_x_course.py. Progress: model().course, so it is part of the exported progress.
import { loadData } from '../core/data.js';
import { setManifest, unlock, say, stop, sfx } from '../core/audio.js';
import { model, save, record, noteReading, addTime } from '../core/model.js';
import { checkWord, checkSentence } from '../core/check.js';
import { h, L1, sentenceEl, closePopup, choices, markChoices, textInput, swedishKeys, shuffle, testAnswer } from '../core/ui.js';
import { getSettings } from '../core/storage.js';
import { applyI18n } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { loadEnglish, hasEn } from '../listen/clips.js';
import { T } from './strings.js';
import { track, playerEl } from './player.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); const bar = document.getElementById('bar');
const Q = new URLSearchParams(location.search);
// The second wave: a lesson is due to be said in Swedish after 3 more lessons or a week. (Assimil waits about 50 lessons; a longer course can raise LATER.)
const LATER = 3, WEEK = 7 * 864e5;
let D, C, player = null, tapped = new Set();
const state = () => (model().course ??= { done: {}, said: {}, ear: {} });
const ru = () => getSettings().ui === 'ru';
const title = (x) => (ru() ? x.title_ru : x.title_en);
const has = (id) => D.has.t.has(id);
const speak = (x, id = x.a, text = x.sv) => { player?.audio.pause(); return say(text, { f: 't', id }); };
const hearBtn = (x, id, text) => h('button', { class: 'speak small', 'aria-label': T('hearAgain'), title: T('hearAgain'), onclick: () => speak(x, id, text) }, '🔊');
const isDue = (x) => { const s = state(); const at = s.done[x.n]; return !!at && !s.said[x.n] && (Date.now() - at > WEEK || C.lessons.filter((y) => y.n > x.n && s.done[y.n]).length >= LATER); };
function show(...els) { closePopup(); stop(); player?.close(); player = null; app.replaceChildren(...els.filter(Boolean)); window.scrollTo(0, 0); }

// ---------- list of lessons
function home() {
  const s = state(); const next = C.lessons.find((x) => !s.done[x.n]); const due = C.lessons.find(isDue); bar.style.width = (100 * Object.keys(s.done).length) / C.lessons.length + '%';
  show(h('h2', {}, '📘 ' + T('title')), h('p', {}, T('intro')), h('p', { class: 'muted' }, T('waves')),
    h('div', { class: 'row' }, next ? h('a', { class: 'btn primary', id: 'go', href: `course.html?l=${next.n}` }, '▶ ' + T('next', { n: next.n })) : h('span', {}, '✓ ' + T('allDone')),
      due ? h('a', { class: 'btn', href: `course.html?l=${due.n}&tab=say` }, '🗣️ ' + T('again', { n: due.n })) : null),
    h('h3', {}, T('lessons')),
    h('div', { class: 'c-list' }, C.lessons.map((x) => h('a', { class: 'textcard' + (s.done[x.n] ? ' read' : ''), href: `course.html?l=${x.n}${isDue(x) ? '&tab=say' : ''}` },
      h('span', { class: 'lvl' }, `${T('lesson', { n: x.n })} · ${x.g ? x.lv : T('review')}`), h('b', { lang: 'sv' }, x.title), h('small', {}, title(x)),
      s.done[x.n] ? h('span', { class: 'done' }, isDue(x) ? '🗣️ ' + T('due') : s.said[x.n] ? '✓✓ ' + T('said') : '✓ ' + T('done')) : null))),
    h('h3', {}, '👂 ' + T('byEar')), h('p', { class: 'muted' }, T('byEarD')),
    h('div', { class: 'c-list' }, C.grammar.map((u) => { const r = s.ear[u.g]; return h('a', { class: 'textcard', href: `course.html?g=${u.g}` }, h('span', { class: 'lvl' }, u.lv), h('b', {}, L1(u)), r ? h('small', {}, T('best', r)) : null); })));
}

// ---------- a track, or the browser's voice when the lesson is not recorded yet
async function mountTrack(box, plan, name, onLine, lines) {
  if (plan.every((x) => !x.id || (x.f === 'en' ? hasEn(x.id) : has(x.id)))) {
    try { const p = playerEl(await track(plan), name, onLine); if (!box.isConnected) return p.close(); player?.close(); player = p; box.replaceChildren(p.el); return; } catch (e) { console.warn('track', e); box.replaceChildren(h('p', { class: 'card note' }, T('failed'))); return; }
  }
  if (!lines) return;
  let on = false; const b = h('button', { class: 'btn', onclick: async () => {
    if (on) { on = false; stop(); return; }
    on = true; b.textContent = '⏹ ' + T('stopAll');
    for (let i = 0; i < lines.length && on && b.isConnected; i++) { onLine(i); await say(lines[i].sv, { f: 't', id: lines[i].a }); }
    on = false; onLine(-1); b.textContent = '▶ ' + T('playAll');
  } }, '▶ ' + T('playAll'));
  box.replaceChildren(h('div', { class: 'c-player' }, b, h('p', { class: 'muted small' }, T('noClips'))));
}

// ---------- one lesson
function lesson(x) {
  const t0 = Date.now(); tapped = new Set(); let tr = true, text = true, tab = ''; bar.style.width = '0%';
  const lines = x.s.map((s, i) => {
    const notes = x.notes.map((n, k) => [n, k]).filter(([n]) => n.i === i);
    return h('div', { class: 'c-line' }, hearBtn(s), h('div', { class: 'two' },
      h('div', {}, h('span', { class: 'who' }, s.who), notes.map(([, k]) => h('button', { class: 'c-n', 'aria-label': `${T('notes')} ${k + 1}`, onclick: () => noteEls[k].scrollIntoView({ block: 'center', behavior: 'smooth' }) }, `[${k + 1}]`)), sentenceEl(D, s, { tapped })),
      h('p', { class: 'tr' }, L1(s))));
  });
  const noteEls = x.notes.map((n, k) => h('li', { id: 'n' + k }, h('span', { class: 'muted' }, `[${k + 1}] `), h('span', { class: 'w', lang: 'sv' }, n.w), h('div', { html: L1(n) })));
  const notesEl = h('section', {}, h('h3', {}, T('notes')), h('ol', { class: 'c-notes' }, noteEls));
  const textB = h('button', { class: 'chip', onclick: () => { text = !text; sync(); } }); const trB = h('button', { class: 'chip', onclick: () => { tr = !tr; sync(); } });
  const hint = h('p', { class: 'muted' }); const sound = h('div', {}); const body = h('div', { id: 'text' }, lines); const extra = h('div', {});
  const tabs = h('div', { class: 'c-tabs', role: 'tablist' }, ['hear', 'read', 'speak', 'ex', 'say'].map((k) => h('button', { role: 'tab', 'data-tab': k, onclick: () => go(k) }, T('tab' + k[0].toUpperCase() + k.slice(1)))));
  const sync = () => {
    body.hidden = !text; notesEl.hidden = tab !== 'read'; textB.textContent = T(text ? 'hideText' : 'showText'); trB.textContent = T(tr ? 'hideTr' : 'showTr'); trB.hidden = !text;
    body.querySelectorAll('.tr').forEach((e) => { e.hidden = !tr; });
  };
  const onLine = (i) => lines.forEach((l, k) => l.classList.toggle('now', k === i));
  const views = h('div', {}, hint, sound, h('div', { class: 'row' }, textB, trB), body, notesEl);
  const go = (k) => {
    tab = k; stop(); player?.audio.pause(); closePopup(); tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === k)));
    views.hidden = k === 'ex' || k === 'say'; extra.replaceChildren();
    if (k === 'ex') exercises(x, extra, t0); else if (k === 'say') sayIt(x, extra);
    else { hint.textContent = T(k); text = k === 'read'; tr = k === 'read'; sync(); extra.append(h('div', { class: 'row end' }, h('button', { class: 'btn primary', id: 'nexttab', onclick: () => { go({ hear: 'read', read: 'speak', speak: 'ex' }[k]); window.scrollTo(0, 0); } }, '→'))); extra.querySelector('#nexttab').textContent = T('tab' + { hear: 'Read', read: 'Speak', speak: 'Ex' }[k]) + ' →'; }
  };
  show(h('a', { class: 'link', href: 'course.html' }, '← ' + T('all')), h('p', { class: 'muted small' }, `${T('lesson', { n: x.n })} · ${x.lv}`), h('h2', { lang: 'sv' }, x.title), h('p', { class: 'muted' }, title(x)), tabs, views, extra);
  const plan = x.s.flatMap((s, i) => [{ f: 't', id: s.a, line: i }, { gap: 0.45 }]);
  mountTrack(sound, plan, `svenska-kurs-${x.n}.mp3`, onLine, x.s);
  go(['hear', 'read', 'speak', 'ex', 'say'].includes(Q.get('tab')) ? Q.get('tab') : 'hear');
}

function exercises(x, root, t0) {
  const res = [];
  const ex1 = x.x.map((s) => {
    const tr = h('p', { class: 'tr', hidden: true }, L1(s)); const b = h('button', { class: 'link', onclick: () => { tr.hidden = false; b.remove(); } }, T('showTr'));
    return h('div', { class: 'c-ex' }, h('div', { class: 'row' }, hearBtn(s), sentenceEl(D, s, { tapped })), b, tr);
  });
  const ex2 = x.f.map((s, k) => {
    const want = s.sv.slice(s.tk[s.gap][0], s.tk[s.gap][1]); const inp = h('input', { type: 'text', class: 'inline', lang: 'sv', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const out = h('span', { class: 'res', role: 'status' }); const btn = h('button', { class: 'btn small', onclick: () => check() }, T('check')); const keys = swedishKeys(inp); testAnswer(inp, want);
    const check = () => {
      if (res[k] != null || !inp.value.trim()) return; const r = checkWord(D, inp.value, want); res[k] = r.ok ? 1 : 0; inp.disabled = true; btn.remove(); keys.remove();
      out.className = 'res ' + (r.ok ? 'ok' : 'bad'); out.textContent = (r.ok ? '✓ ' : '✗ ') + want + (r.notes.length ? ' · ' + r.notes.join(' ') : ''); (r.ok ? sfx.correct : sfx.soft)(); speak(s);
      ex2[k + 1]?.querySelector('input')?.focus();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
    return h('div', { class: 'c-ex' }, sentenceEl(D, s, { gap: s.gap, gapEl: inp, tapped }), h('p', { class: 'tr' }, L1(s)), h('div', { class: 'row' }, btn, keys, out));
  });
  const fin = h('button', { class: 'btn primary', id: 'finish', onclick: () => {
    const s = state(); const first = !s.done[x.n]; s.done[x.n] ||= Date.now(); save();
    if (first) noteReading(D, x.lem, tapped, x.id);
    const got = res.filter((r) => r != null); if (x.g && got.length >= 3) record(D, 'g:' + x.g, got.reduce((a, b) => a + b, 0) / got.length, { act: 'form' });
    addTime(Math.min(2400, (Date.now() - t0) / 1000)); sfx.done();
    const next = C.lessons.find((y) => y.n > x.n && !s.done[y.n]); const unit = C.grammar.find((u) => u.g === x.g); bar.style.width = '100%';
    show(h('section', { class: 'summary center' }, h('h2', {}, '✓ ' + T('finished', { n: x.n })), got.length ? h('p', {}, T('result', { ok: got.filter(Boolean).length, n: got.length })) : null, h('p', { class: 'muted' }, T('finishedD')),
      h('div', { class: 'row center' }, h('a', { class: 'btn', href: 'course.html' }, T('all')), unit ? h('a', { class: 'btn', href: `course.html?g=${unit.g}` }, '👂 ' + T('toEar')) : null, next ? h('a', { class: 'btn primary', href: `course.html?l=${next.n}` }, T('nextLesson')) : null)));
  } }, T('finish'));
  root.replaceChildren(h('h3', {}, T('ex1')), h('p', { class: 'muted' }, T('ex1d')), ...ex1, h('h3', {}, T('ex2')), h('p', { class: 'muted' }, T('ex2d')), ...ex2, h('div', { class: 'row end' }, fin));
}

// ---------- say it: the meaning or a sentence to change → the learner answers → the right sentence is heard
/** items: [{sv, a, tk, en, ru, cue?, ca?}] ; resolves with [0|1, …] */
async function produce(root, items) {
  const res = [];
  for (const [i, s] of items.entries()) {
    const ok = await new Promise((done) => {
      const inp = textInput({ placeholder: T('typeOr') }); const out = h('div', {}); testAnswer(inp, s.sv);
      const cue = s.cue ? h('p', { class: 'c-cue', lang: 'sv', hidden: true }, s.cue) : null;
      const reveal = async () => {
        if (out.childElementCount) return; const typed = inp.value.trim(); const r = typed ? checkSentence(D, typed, s.sv) : null; inp.disabled = true; row.remove(); keys.remove(); if (cue) { cue.hidden = false; more?.remove(); }
        const end = (y) => () => { document.removeEventListener('keydown', key); done(y); };
        const good = h('button', { class: 'btn' + (!r || r.ok ? ' primary' : ''), id: 'good', onclick: end(1) }, T('got')); const no = h('button', { class: 'btn', id: 'no', onclick: end(0) }, T('not'));
        const key = (e) => { if (!out.isConnected) return document.removeEventListener('keydown', key); if (e.key === '1') no.click(); else if (e.key === '2') good.click(); };
        document.addEventListener('keydown', key);
        out.append(h('div', { class: 'fb ' + (r ? (r.ok ? 'ok' : 'partial') : 'ok') }, sentenceEl(D, s, {}), s.cue ? h('p', { class: 'tr' }, L1(s)) : null, r && r.notes.length ? h('ul', {}, r.notes.map((n) => h('li', {}, n))) : null),
          h('div', { class: 'row end' }, hearBtn(s), no, good));
        if (r) (r.ok ? sfx.correct : sfx.soft)(); (r && !r.ok ? no : good).focus({ preventScroll: true }); speak(s);
      };
      const keys = swedishKeys(inp); const row = h('div', { class: 'row end' }, h('button', { class: 'btn primary', id: 'reveal', onclick: reveal }, T('show')));
      const more = cue ? h('button', { class: 'link', onclick: () => { cue.hidden = false; more.remove(); } }, T('cueText')) : null;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); reveal(); } });
      root.replaceChildren(...[h('p', { class: 'muted small' }, `${i + 1} / ${items.length}`), cue ? h('div', { class: 'row' }, h('button', { class: 'speak', onclick: () => speak(s, s.ca, s.cue) }, '🔊 ' + T('hearAgain')), more) : h('p', { class: 'c-big' }, L1(s)), cue, inp, keys, row, out].filter(Boolean));
      if (cue) speak(s, s.ca, s.cue);
    });
    res.push(ok); bar.style.width = (100 * (i + 1)) / items.length + '%'; stop();
  }
  return res;
}
/** Runs produce, shows the result and offers the missed ones again. */
async function rounds(root, items, onFirst, after = []) {
  let list = items, first = true;
  while (list.length) {
    const res = await produce(root, list); const missed = list.filter((_, i) => !res[i]); if (first) onFirst(res); first = false;
    const again = await new Promise((ok) => root.replaceChildren(h('section', { class: 'summary center' }, h('h3', {}, T('result', { ok: list.length - missed.length, n: list.length })), missed.length ? h('p', { class: 'muted' }, T('resultD')) : null,
      h('div', { class: 'row center' }, missed.length ? h('button', { class: 'btn', id: 'redo', onclick: () => ok(true) }, T('redo')) : null, ...after.map(([label, f]) => h('button', { class: 'btn primary', id: 'after', onclick: () => { ok(false); f(); } }, label))))));
    if (!again) return; list = missed;
  }
}
function handsfree(name, plan, text) {
  if (!plan.every((x) => !x.id || (x.f === 'en' ? hasEn(x.id) : has(x.id)))) return null;
  const box = h('div', {}); const b = h('button', { class: 'btn small', onclick: () => { b.disabled = true; mountTrack(box, plan, name, () => {}); } }, '🎧 ' + T('prepare'));
  box.append(b); return h('details', { class: 'card' }, h('summary', {}, '🎧 ' + T('handsfree')), h('p', { class: 'muted small' }, text), box);
}
function sayIt(x, root) {
  const box = h('section', { class: 'card' }); const t0 = Date.now();
  const plan = x.s.flatMap((s, i) => [{ f: 'en', id: `${x.id}_${i}` }, { gap: Math.max(2, s.sv.length * 0.09 + 1) }, { f: 't', id: s.a }, { gap: 0.8 }, { f: 't', id: s.a }, { gap: 1.2 }]);
  root.replaceChildren(...[h('p', { class: 'muted' }, T('sayD')), handsfree(`svenska-kurs-${x.n}-tala.mp3`, plan, T('handsfreeSay')), box].filter(Boolean));
  rounds(box, x.s, () => { state().said[x.n] = Date.now(); save(); addTime(Math.min(1200, (Date.now() - t0) / 1000)); }, [[T('all'), () => { location.href = 'course.html'; }]]);
}

// ---------- grammar by ear
function ear(u) {
  const t0 = Date.now(); const g = D.G.get(u.g); const box = h('section', { class: 'card' }); bar.style.width = '0%';
  const plan = [...(hasEn(u.id + '_i') ? [{ f: 'en', id: u.id + '_i' }, { gap: 1.2 }] : []), ...u.d.flatMap((s) => [{ f: 't', id: s.ca }, { gap: Math.max(2.2, s.sv.length * 0.09 + 1.2) }, { f: 't', id: s.a }, { gap: 0.9 }, { f: 't', id: s.a }, { gap: 1.4 }])];
  show(...[h('a', { class: 'link', href: 'course.html' }, '← ' + T('all')), h('h2', {}, '👂 ' + L1(u)), h('p', { html: L1(u.tip) }), g ? h('details', {}, h('summary', { class: 'muted' }, L1(g)), h('p', { html: ru() ? g.ex_ru : g.ex_en })) : null,
    handsfree(`svenska-grammatik-${u.g}.mp3`, plan, T('handsfreeEar')), h('h3', { id: 'part' }, `1. ${T('part1')}`), h('p', { id: 'do' }, L1(u.do)), box].filter(Boolean));
  let score = [];
  const finish = (more) => {
    score = [...score, ...more]; const ok = score.filter(Boolean).length; state().ear[u.g] = { ok, n: score.length, at: Date.now() }; save();
    record(D, 'g:' + u.g, ok / score.length, { act: 'form' }); addTime(Math.min(1200, (Date.now() - t0) / 1000)); sfx.done();
    document.getElementById('part').textContent = '✓ ' + L1(u); document.getElementById('do').textContent = '';
    box.replaceChildren(h('div', { class: 'center' }, h('h3', {}, T('result', { ok, n: score.length })), h('div', { class: 'row center' }, h('a', { class: 'btn primary', id: 'home', href: 'course.html' }, T('all')))));
  };
  const part2 = async () => {
    document.getElementById('part').textContent = `2. ${T('part2')}`; document.getElementById('do').textContent = ''; const res = [];
    for (const l of shuffle(u.l)) {
      const [q, right, wrong] = ru() ? l.ru : l.en; const opts = shuffle([right, wrong]); const ans = h('div', {});
      box.replaceChildren(h('div', { class: 'row' }, h('button', { class: 'speak', onclick: () => speak(l) }, '🔊 ' + T('hearAgain'))), h('p', { class: 'c-big' }, q), ans); speak(l);
      const { i, box: b } = await choices(ans, opts, { correct: opts.indexOf(right) }); const ok = opts[i] === right; res.push(ok ? 1 : 0); markChoices(b, i, opts.indexOf(right)); (ok ? sfx.correct : sfx.soft)();
      await new Promise((go) => { const n = h('button', { class: 'btn primary', id: 'nextq', onclick: go }, '→'); ans.append(h('p', { class: 'c-cue', lang: 'sv' }, l.sv), h('div', { class: 'row end' }, n)); n.focus({ preventScroll: true }); });
    }
    finish(res);
  };
  rounds(box, shuffle(u.d), (res) => { score = res; if (!u.l.length) finish([]); }, u.l.length ? [[`2. ${T('part2')} →`, part2]] : []);
}

document.getElementById('exit').addEventListener('click', () => { location.href = Q.get('l') || Q.get('g') ? 'course.html' : './'; });
document.addEventListener('pointerdown', unlock, { once: true });
(async () => {
  const get = (f) => fetch(new URL('../../data/' + f, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${r.status} ${f}`); return r.json(); });
  [D, C] = await Promise.all([loadData(), get('course.json'), loadEnglish()]); setManifest(D.has);
  const x = C.lessons.find((l) => l.n === +Q.get('l')); const u = C.grammar.find((g) => g.g === Q.get('g'));
  if (x) lesson(x); else if (u) ear(u); else home();
})().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
