// Situations (you answer another person, in three rounds) and puzzle stories (parts with a guess before each answer).
// Content: data/talks.json, made by tools/build_x_talk.py. Clips: audio/t/<id>_<line>.mp3.
import { loadData, gloss } from '../core/data.js';
import { setManifest, unlock, say, stop, sfx } from '../core/audio.js';
import { model, record, addTime, noteReading } from '../core/model.js';
import { getSettings, saveSettings, store } from '../core/storage.js';
import { h, L1, TEST, sentenceEl, wordPopup, closePopup, choices, markChoices, shuffle, speakBtn, slowBtn, startTask } from '../core/ui.js';
import { checkSentence } from '../core/check.js';
import { applyI18n, t } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { srAvailable, listenSv } from '../drill/speech.js';
import { reorder } from '../acts/grammar.js';
import { write } from '../acts/reading.js';
import { T } from './strings.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); let D = null; let run = 0;      // run: goes up when a page is left, so that old loops end
const ui = (o, k) => (getSettings().ui === 'ru' ? o[k + '_ru'] : o[k + '_en']);
const wait = (ms) => new Promise((r) => setTimeout(r, TEST ? 5 : ms));
const state = () => store.get('talk', {});
const setState = (id, x) => { const s = state(); s[id] = { ...s[id], ...x, at: Date.now() }; store.set('talk', s); };
const key = (s) => ({ f: 't', id: s.tid });
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const show = (el) => requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }));
/** a button that ends the wait when pressed */
const pressed = (box, label, cls = 'btn primary next') => new Promise((res) => {
  const row = h('div', { class: 'row end dock' }, h('button', { class: cls, onclick: () => { document.removeEventListener('keydown', onKey); row.remove(); res(); } }, label));
  const onKey = (e) => { if (!row.isConnected) return document.removeEventListener('keydown', onKey); if (e.key === 'Enter' && !e.repeat && !e.target.matches('input,textarea,button,.w')) { e.preventDefault(); row.firstChild.click(); } };
  box.append(row); setTimeout(() => document.addEventListener('keydown', onKey), 50); show(row);
});

(async () => {
  D = await loadData(); setManifest(D.has);
  const list = await (await fetch('data/talks.json')).json();
  for (const x of list) x.s.forEach((s, i) => { s.id = s.tid = `${x.id}_${i}`; s.g = []; s.lemmas = [...new Set(s.tk.filter((k) => k[4] === 'w').map((k) => k[2]))]; });
  document.addEventListener('pointerdown', unlock, { once: true });
  const open = () => {
    run++; stop(); closePopup(); window.scrollTo(0, 0);
    const x = list.find((y) => y.id === new URLSearchParams(location.search).get('t'));
    if (!x) library(list); else (x.kind === 'talk' ? talkIntro : storyIntro)(x);
  };
  window.addEventListener('popstate', open); open();
})().catch((e) => { console.error(e); app.append(h('p', { class: 'err' }, String(e))); });

// ------------------------------------------------------------------ the list
function library(list) {
  const st = state();
  const card = (x) => {
    const s = st[x.id] || {}; const n = x.kind === 'talk' ? 3 : partsOf(x).length; const k = Math.min(n, s.done ? n : s.st || 0);
    return h('a', { class: 'textcard tk-card', href: 'talk.html?t=' + x.id }, h('span', { class: 'tk-ico', 'aria-hidden': 'true' }, x.icon), h('span', { class: 'lvl' }, x.lv),
      h('b', { lang: 'sv' }, x.title), h('small', {}, ui(x, 'title')),
      h('span', { class: 'tk-dots', role: 'img', 'aria-label': `${k} / ${n}` }, Array.from({ length: n }, (_, i) => h('i', { class: i < k ? 'on' : '' }))));
  };
  const part = (kind, a, b) => h('section', { class: 'lib' }, h('h2', {}, T(a)), h('p', { class: 'muted' }, T(b)), h('div', { class: 'levels' }, list.filter((x) => x.kind === kind).map(card)));
  app.replaceChildren(part('talk', 'talks', 'talksD'), part('mystery', 'stories', 'storiesD'));
}
function head(x) {
  return [h('a', { class: 'link', href: 'talk.html' }, '← ' + T('back')),
    h('header', { class: 'tk-head' }, h('span', { class: 'tk-big', 'aria-hidden': 'true' }, x.icon), h('div', {}, h('h2', { lang: 'sv' }, x.title), h('p', { class: 'muted' }, `${ui(x, 'title')} · ${x.lv}`)))];
}
function wordsRow(x) {
  return h('div', {}, h('h3', {}, T('words')), h('div', { class: 'row wrap' }, x.words.map((id) => {
    const w = D.L.get(id); if (!w) return null;
    const b = h('button', { class: 'chip', onclick: (e) => { e.stopPropagation(); wordPopup(D, b, id, { surface: w.l }); say(w.l, { f: 'w', id }); } }, h('b', { lang: 'sv' }, w.l), ' ', h('small', { class: 'muted' }, gloss(D, w, getSettings().gloss).split(/[;,]/)[0]));
    return b;
  })));
}
const noAudio = (x) => (x.s.every((s) => D.has.t.has(s.tid)) ? null : h('p', { class: 'muted small' }, T('noAudio')));

// ------------------------------------------------------------------ situations
function talkIntro(x) {
  const done = state()[x.id]?.st || 0; const other = Object.values(x.who)[0]; let mode = Math.min(3, done + 1);
  const modes = h('div', { class: 'row wrap tk-modes', role: 'group', 'aria-label': T('round') });
  const draw = () => modes.replaceChildren(...[1, 2, 3].map((m) => h('button', { class: 'chip' + (m === mode ? ' on' : ''), 'aria-pressed': String(m === mode), onclick: () => { mode = m; draw(); } }, `${m}. ${T('r' + m)}${m <= done ? ' ✓' : ''}`)));
  draw();
  app.replaceChildren(...head(x), h('section', { class: 'card' }, h('p', {}, L1(x.i)), h('p', { class: 'muted' }, `${T('youTalk')}: `, h('b', { lang: 'sv' }, other.sv), ` (${L1(other)})`), wordsRow(x)), noAudio(x) || '',
    modes, h('div', { class: 'row center' }, h('button', { class: 'btn primary huge', onclick: () => talk(x, mode) }, '▶ ' + T('start'))));
}
function bubble(x, s, { hidden } = {}) {
  const me = s.w === 'J'; const tr = h('p', { class: 'tr', hidden: true }, L1(s));
  const text = h('div', { class: 'tk-text', hidden: !!hidden }, sentenceEl(D, s, { sid: s.id }), tr);
  const open = h('button', { class: 'link small', onclick: () => { text.hidden = false; open.remove(); } }, T('showText'));
  return h('div', { class: 'tk-b' + (me ? ' me' : '') }, h('small', { class: 'tk-who', lang: me ? null : 'sv' }, me ? T('you') : x.who[s.w].sv),
    h('div', { class: 'tk-in' }, speakBtn(s.sv, key(s)), hidden ? open : null, text, h('button', { class: 'icon', title: t('translation'), 'aria-label': t('translation'), onclick: () => { text.hidden = false; open.remove(); tr.hidden = !tr.hidden; } }, '⇄')));
}
async function talk(x, mode) {
  const my = ++run; const t0 = Date.now(); const log = h('div', { class: 'tk-log' }); const box = h('section', { class: 'tk-now' });
  const bar = h('div', { class: 'tk-bar' }, h('div', {})); let right = 0, asked = 0; const mine = x.s.filter((s) => s.w === 'J');
  app.replaceChildren(...head(x), bar, log, box);
  for (const [i, s] of x.s.entries()) {
    bar.firstChild.style.width = Math.round((100 * i) / x.s.length) + '%'; startTask();
    if (s.w !== 'J') {
      const b = bubble(x, s, { hidden: true }); log.append(b); show(b); await wait(350);
      if (my !== run) return; b.classList.add('talking'); await say(s.sv, key(s)); b.classList.remove('talking'); if (my !== run) return;
      if (mode === 1 && !x.q.some((q) => q.at === i)) b.querySelector('.link')?.click();
      for (const q of x.q.filter((y) => y.at === i)) {
        const ok = await ask(box, q); if (my !== run) return; asked++; right += ok;
        b.querySelector('.link')?.click(); box.replaceChildren();
        record(D, 'g:listening', ok, { act: 'listen' }); for (const l of s.lemmas) record(D, 'l:' + l, ok ? 1 : 0.4, { act: 'listen', primary: false });
      }
      continue;
    }
    const part = longest(s); const how = mode === 2 && part.words < 3 ? 1 : mode;
    const y = await (how === 1 ? chooseLine : how === 2 ? buildLine : sayLine)(box, s, mine, part); if (my !== run) return;
    asked++; right += y >= 0.7 ? 1 : 0; box.replaceChildren();
    const b = bubble(x, s); log.append(b); show(b); if (how !== 2) await say(s.sv, key(s)); if (my !== run) return; await wait(250);
  }
  bar.firstChild.style.width = '100%'; addTime(Math.min(1200, (Date.now() - t0) / 1000));
  setState(x.id, { st: Math.max(state()[x.id]?.st || 0, mode), n: (state()[x.id]?.n || 0) + 1 }); sfx.done();
  box.replaceChildren(h('div', { class: 'card tk-end' }, h('h2', {}, '🎉 ' + T('done')), h('p', {}, T('right', { a: right, b: asked })), playAllBtn(x, log, my),
    h('div', { class: 'row center' }, h('button', { class: 'btn', onclick: () => talk(x, mode) }, T('again')),
      mode < 3 ? h('button', { class: 'btn primary', onclick: () => talk(x, mode + 1) }, T('next', { r: T('r' + (mode + 1)) })) : h('a', { class: 'btn primary', href: 'talk.html' }, T('back')))));
  show(box);
}
/** plays all lines, the one that is heard is marked */
function playAllBtn(x, log, my, label = T('whole')) {
  let on = 0; const b = h('button', { class: 'btn' }, '▶ ' + label);
  b.onclick = async () => {
    if (on) { on = 0; stop(); b.textContent = '▶ ' + label; return; }
    const k = on = Date.now(); b.textContent = '■ ' + T('stop'); const rows = [...log.querySelectorAll('.tk-b,.tk-line')];
    for (const [i, s] of x.s.entries()) { if (on !== k || my !== run) return; rows[i]?.classList.add('talking'); if (rows[i]) show(rows[i]); await say(s.sv, key(s)); rows[i]?.classList.remove('talking'); if (on === k) await wait(200); }
    if (on === k) { on = 0; b.textContent = '▶ ' + label; }
  };
  return h('div', { class: 'row center' }, b);
}
/** the longest sentence of a line, as a sentence of its own: {s, before, after, words} */
function longest(s) {
  const cut = [...s.sv.matchAll(/[^.!?]+[.!?]+/g)].map((m) => { const a = m.index + m[0].search(/\S/); return { a, b: m.index + m[0].length }; });
  const n = (c) => s.tk.filter((k) => k[0] >= c.a && k[1] <= c.b).length; const c = cut.sort((p, q) => n(q) - n(p))[0] || { a: 0, b: s.sv.length };
  return { s: { ...s, sv: s.sv.slice(c.a, c.b), tk: s.tk.filter((k) => k[0] >= c.a && k[1] <= c.b).map((k) => [k[0] - c.a, k[1] - c.a, ...k.slice(2)]) }, before: s.sv.slice(0, c.a).trim(), after: s.sv.slice(c.b).trim(), words: n(c) };
}
const noteWords = (s, y, act) => { for (const l of s.lemmas) record(D, 'l:' + l, y, { act, primary: false }); };
async function chooseLine(box, s, mine) {
  const near = mine.filter((o) => o !== s && o.sv !== s.sv).sort((a, b) => Math.abs(a.sv.length - s.sv.length) - Math.abs(b.sv.length - s.sv.length)).slice(0, 5);
  const opts = shuffle([s, ...shuffle(near).slice(0, 2)]); const c = opts.indexOf(s);
  const card = h('div', { class: 'card tk-card2' }, h('span', { class: 'tag' }, T('whatSay')), h('p', { class: 'big2' }, L1(s))); box.replaceChildren(card); show(card); sfx.ask();
  const { i, box: ob } = await choices(card, opts.map((o) => o.sv), { lang: 'sv', correct: c });
  markChoices(ob, i, c); i === c ? sfx.correct() : sfx.soft(); noteWords(s, i === c ? 1 : 0.4, 'cloze');
  if (i === c) await wait(450); else await pressed(card, T('cont'));
  return i === c ? 1 : 0;
}
async function buildLine(box, s, mine, p) {
  const root = h('div', { class: 'task' }); box.replaceChildren(root); show(root);
  if (p.before || p.after) root.append(h('p', { class: 'muted', lang: 'sv' }, [p.before, '…', p.after].filter(Boolean).join(' ')));
  const out = await reorder({ D, root }, { sentence: p.s, grammar: null }); const y = out[0]?.y ?? 0;
  for (const o of out) record(D, o.key, o.y, { act: o.act, primary: o.primary });
  noteWords(s, y ? 1 : 0.5, 'reorder'); return y;
}
async function sayLine(box, s) {
  const said = h('p', { class: 'muted', 'aria-live': 'polite' }); const card = h('div', { class: 'card tk-card2' }, h('span', { class: 'tag' }, T('sayIt')), h('p', { class: 'big2' }, L1(s)), said);
  box.replaceChildren(card); show(card); sfx.ask(); let best = -1;
  await new Promise((done) => {
    let rec = null; const mic = h('button', { class: 'btn rec' }, '🎤 ' + T('speak')); const row = h('div', { class: 'row center' }, srAvailable() ? mic : null, h('button', { class: 'btn primary tk-show', onclick: () => { rec?.stop(); row.remove(); done(); } }, T('show'))); card.append(row);
    mic.onclick = async () => {
      if (rec) return rec.stop();
      stop(); rec = listenSv(12000); mic.classList.add('on'); said.textContent = T('listening'); const r = await rec.result; rec = null; mic.classList.remove('on'); if (!row.isConnected) return;
      if (!r.alts?.length) { said.textContent = T('notHeard'); if (r.error) mic.remove(); return; }
      const top = r.alts.map((a) => ({ a, y: checkSentence(D, a, s.sv).y })).sort((a, b) => b.y - a.y)[0]; best = top.y; said.replaceChildren(T('heard') + ': ', h('b', { lang: 'sv' }, top.a)); if (top.y >= 0.9) { sfx.correct(); row.remove(); done(); }
    };
  });
  card.append(h('div', { class: 'tk-in' }, sentenceEl(D, s, { sid: s.id }), speakBtn(s.sv, key(s)), slowBtn(s.sv, key(s)))); say(s.sv, key(s));
  if (best < 0.9) { card.append(h('p', { class: 'muted center' }, t('selfRate'))); const { i } = await choices(card, [t('rateEasy'), t('rateOk'), t('rateHard')], { correct: 0 }); best = [1, 0.75, 0.4][i]; }
  record(D, 'g:speaking', best, { act: 'shadow' }); noteWords(s, best >= 0.7 ? 1 : 0.4, 'recall'); return best;
}
async function ask(box, q) {
  const opts = shuffle(q.a); const c = opts.indexOf(q.a[0]); const card = h('div', { class: 'card tk-card2' + (q.guess ? ' tk-guess' : '') }, h('span', { class: 'tag' }, q.guess ? '🔎 ' + T('guess') : T('question')), h('p', { class: 'big2', lang: 'sv' }, q.q), q.guess ? h('p', { class: 'muted small' }, T('guessNote')) : null);
  box.replaceChildren(card); show(card); q.guess ? sfx.think() : sfx.ask();
  const { i, box: ob } = await choices(card, opts, { lang: 'sv', correct: c });
  if (q.guess) { [...ob.children].forEach((b, k) => { b.disabled = true; if (k === i) b.classList.add('tk-mine'); }); return opts[i]; }
  markChoices(ob, i, c); i === c ? sfx.correct() : sfx.soft();
  if (i === c) await wait(700); else await pressed(card, T('cont'));
  return i === c ? 1 : 0;
}

// ------------------------------------------------------------------ puzzle stories
function partsOf(x) { const out = [[]]; x.s.forEach((s, i) => { out.at(-1).push(i); if (s.end) out.push([]); }); return out; }
function storyIntro(x) {
  const s = state()[x.id] || {}; const n = partsOf(x).length; const from = s.done ? 0 : Math.min(s.st || 0, n - 1);
  const hide = h('input', { type: 'checkbox', checked: getSettings().talkHide, onchange: (e) => saveSettings({ talkHide: e.target.checked }) });
  app.replaceChildren(...head(x), h('section', { class: 'card' }, h('p', {}, L1(x.i)), h('p', { class: 'muted' }, T('parts', { n })), wordsRow(x), h('label', { class: 'field check' }, hide, h('span', {}, T('hideText')))), noAudio(x) || '',
    h('div', { class: 'row center' }, h('button', { class: 'btn primary huge', onclick: () => story(x, from) }, '▶ ' + (from ? T('goOn', { i: from + 1 }) : T('start')))));
}
async function story(x, from) {
  const my = ++run; const t0 = Date.now(); const parts = partsOf(x); const log = h('div', { class: 'tk-story' }); const box = h('section', { class: 'tk-now' });
  const bar = h('div', { class: 'tk-bar' }, h('div', {})); app.replaceChildren(...head(x), bar, log, box);
  const guesses = from ? { ...state()[x.id]?.guess } : {}; const tapped = new Set(); let right = 0, asked = 0;
  const line = (s, hidden) => {
    const tr = h('p', { class: 'tr', hidden: true }, L1(s)); const who = x.who[s.w];
    const text = h('div', { class: 'tk-text', hidden }, sentenceEl(D, s, { sid: s.id, tapped }), tr);
    const open = h('button', { class: 'link small', onclick: () => { text.hidden = false; open.remove(); } }, T('showText'));
    return h('div', { class: 'tk-line' + (who ? ' voice' : '') }, speakBtn(s.sv, key(s)), h('div', { class: 'tk-body' }, who ? h('small', { class: 'tk-who', lang: 'sv' }, who.sv) : null, hidden ? open : null, text),
      h('button', { class: 'icon', title: t('translation'), 'aria-label': t('translation'), onclick: () => { text.hidden = false; open.remove(); tr.hidden = !tr.hidden; } }, '⇄'));
  };
  for (const [p, ids] of parts.entries()) {
    log.append(h('h3', { class: 'tk-part' }, T('part', { i: p + 1, n: parts.length })));
    if (p < from) { for (const i of ids) log.append(line(x.s[i], false)); continue; }
    bar.firstChild.style.width = Math.round((100 * p) / parts.length) + '%'; let skip = false; startTask();
    for (const i of ids) {
      const s = x.s[i]; const el = line(s, !!getSettings().talkHide && !skip); log.append(el);
      if (!skip) {
        const b = h('div', { class: 'row end' }, h('button', { class: 'link', onclick: () => { skip = true; stop(); b.remove(); go(); } }, T('skip') + ' ⏭')); let go; const cut = new Promise((r) => { go = r; });
        box.replaceChildren(b); show(b); el.classList.add('talking'); await Promise.race([say(s.sv, key(s)).then(() => wait(350)), cut]); el.classList.remove('talking'); if (my !== run) return; b.remove();
      }
      for (const q of x.q.filter((y) => y.at === i)) {
        if (skip) skip = false;
        const a = await ask(box, q); if (my !== run) return;
        if (q.guess) { guesses[q.q] = a; setState(x.id, { guess: guesses }); await wait(300); } else { asked++; right += a; box.replaceChildren(); record(D, 'g:listening', a, { act: 'listen' }); }
      }
    }
    setState(x.id, { st: p + 1 });
    if (p < parts.length - 1) { const c = box.querySelector('.tk-guess') || box; await pressed(c, T('nextPart') + ' ▶'); if (my !== run) return; box.replaceChildren(); }
  }
  bar.firstChild.style.width = '100%'; sfx.done(); addTime(Math.min(1200, (Date.now() - t0) / 1000)); setState(x.id, { done: 1, st: 0, n: (state()[x.id]?.n || 0) + 1 });
  noteReading(D, Object.keys(x.lem), tapped, null); for (const l of tapped) record(D, 'l:' + l, 0, { act: 'read', primary: false });
  const gs = x.q.filter((q) => q.guess && guesses[q.q]);
  const w = h('div', { class: 'task' });
  box.replaceChildren(h('div', { class: 'card tk-end' }, h('h2', {}, '🔓 ' + T('theEnd')), asked ? h('p', {}, T('right', { a: right, b: asked })) : null,
    gs.length ? h('div', {}, h('h3', {}, T('yourGuesses')), h('ul', { class: 'tk-gl' }, gs.map((q) => { const ok = guesses[q.q] === q.a[0]; return h('li', { class: ok ? 'ok' : '' }, h('span', { lang: 'sv' }, q.q), h('b', { lang: 'sv' }, (ok ? '✓ ' : '') + q.a[0]), ok ? null : h('small', { class: 'muted' }, T('noted') + ': ', h('span', { lang: 'sv' }, guesses[q.q]))); }))) : null, playAllBtn(x, log, my, T('all'))),
  h('h3', {}, '✍️ ' + T('retell')), w); show(box.firstChild);
  const y0 = window.scrollY; const wr = write({ D, root: w }, { prompt: x.w }); if (!TEST) { document.activeElement?.blur?.(); window.scrollTo(0, y0); }
  for (const o of await wr) record(D, o.key, o.y, { act: o.act, primary: o.primary }); if (my !== run) return;
  w.append(h('div', { class: 'row center' }, h('a', { class: 'btn primary', href: 'talk.html' }, T('back'))));
}
