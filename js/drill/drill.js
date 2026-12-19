// Phrase drills: Pimsleur-style anticipation + Michel-Thomas build-up + graduated interval recall (3 / 8 / 20 items).
import { loadData } from '../core/data.js';
import { setManifest, unlock, say, tts, stop, sfx } from '../core/audio.js';
import { record, addTime, model } from '../core/model.js';
import { checkSentence, words } from '../core/check.js';
import { h, sentenceEl, textInput, swedishKeys, closePopup, TEST } from '../core/ui.js';
import { getSettings } from '../core/storage.js';
import { applyI18n } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { groups, diffView } from '../acts/grammar.js';
import { surf, skey } from '../acts/common.js';
import { T } from './strings.js';
import { speakL1, listenSv, srAvailable, withTimeout } from './speech.js';
import { buildSession, loadState, saveState, l1Of } from './select.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); const bar = document.getElementById('bar');
const Q = new URLSearchParams(location.search);
const SPEEDUP = Q.get('fast') ? 0.15 : 1;          // test hook: shrink pauses
const GAPS = [3, 8, 20];
const PAUSE_X = { short: 0.75, normal: 1, long: 1.5 };

let D, state, run = null;           // run = current session
let ctl = { skip: null, rate: null, space: null };

// ---------- small utils ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Pause that the learner can cut short (Space / button). Shows a shrinking bar. */
function pauseFor(ms, barEl) {
  ms *= SPEEDUP;
  return new Promise((res) => {
    let t0 = Date.now(); let done = false;
    const fin = () => { if (done) return; done = true; clearInterval(iv); ctl.skip = null; barEl && (barEl.style.width = '0%'); res(); };
    const iv = setInterval(() => { if (run?.dead) return fin(); const f = Math.max(0, 1 - (Date.now() - t0) / ms); if (barEl) barEl.style.width = (f * 100) + '%'; if (f <= 0) fin(); }, 60);
    ctl.skip = fin; if (barEl) barEl.style.width = '100%';
  });
}
const say2 = (s) => withTimeout(say(s.sv, skey(s)), 14000);
const ttsLimited = (txt) => withTimeout(tts(txt, 0.9), 6000);
const nWords = (s) => s.words;
const promptMs = (n) => (1500 + 400 * n) * PAUSE_X[run.opt.pause];

// ---------- chunks for build-up ----------
function chunksOf(s) {
  const W = s.tk.filter((tk) => tk[4] !== 'p');
  let g; try { g = groups(D, s); } catch { g = null; }
  if (!g || !g.length) return null;
  const strs = typeof g[0] === 'string' ? g : g.map((idx) => idx.map((i) => surf(s, W[i])).join(' '));
  // word index ranges
  const out = []; let pos = 0;
  for (const c of strs) { const n = c.split(' ').length; out.push({ text: c, from: pos, to: pos + n }); pos += n; }
  if (pos !== W.length || out.length < 3) return null;
  return { out, W };
}
const shortGloss = (x, lang) => String((lang === 'ru' ? x.ru : x.en) || x.en || '').split(/[;,(]/)[0].trim();
function glossOf(ch, from, to, W) {
  const lang = getSettings().gloss;
  return W.slice(from, to).map((tk) => { const x = D.L.get(tk[2]); return x ? shortGloss(x, lang) : ''; }).filter(Boolean).join(' · ');
}

// ---------- UI pieces ----------
function ui() {
  const phase = h('div', { class: 'd-phase' }); const l1 = h('p', { class: 'd-l1' }); const sv = h('div', { class: 'd-sv' });
  const timer = h('div', { class: 'd-timer' }, h('div', { class: 'd-timer-in' })); const extra = h('div', { class: 'd-extra' });
  const tgt = h('div', { class: 'd-target muted small' }); const btns = h('div', { class: 'd-btns' });
  const card = h('section', { class: 'card d-card' }, tgt, phase, l1, timer, sv, extra);
  app.replaceChildren(card, btns);
  return { phase, l1, sv, timer: timer.firstChild, extra, tgt, btns, card };
}
const setPhase = (U, txt, cls = '') => { U.phase.textContent = txt; U.phase.className = 'd-phase ' + cls; };
const btn = (label, fn, cls = '', key = '') => h('button', { class: 'btn d-btn ' + cls, onclick: fn, 'data-key': key || null }, label);

// ---------- one phrase ----------
async function playPhrase(e) {
  const { s } = e; const U = ui(); const L = l1Of(s, getSettings().gloss);
  e.apps++; let y = null; let explicitEasy = false; let heardTxt = null;
  const mode = run.mode;
  U.tgt.textContent = (e.target.kind === 'l' ? D.L.get(e.target.id)?.l : D.G.get(e.target.id)?.[getSettings().ui === 'ru' ? 'ru' : 'en']) + ' · ' + T(e.target.why) + (e.apps > 1 ? ' · ↺' + e.apps : '');
  U.l1.textContent = L.text; U.l1.lang = L.lang.slice(0, 2);
  const rate = (v, easy) => { if (y !== null) return; y = v; explicitEasy = easy; U.card.classList.add(v >= 0.9 ? 'got' : 'missed'); U.btns.querySelectorAll('[data-rate]').forEach((b) => { b.disabled = true; }); (v >= 0.9 ? sfx.correct : sfx.soft)(); };
  ctl.rate = rate;
  const live = () => !run.dead && run.cur === e;

  // spoken L1 prompt
  setPhase(U, T('sayIt'), 'say');
  await withTimeout(speakL1(L.text, L.lang), 7000); if (!live()) return null;

  // Michel-Thomas style build-up of long phrases (first appearance only)
  if (e.apps === 1 && run.opt.build !== 'off' && nWords(s) >= 7 && mode !== 'type') { await buildUp(e, U, L); if (!live()) return null; }

  if (mode === 'type') return await typeFlow(e, U, L, live);

  // anticipation pause
  const rateBtns = mode === 'hands' && run.opt.self ? [btn('✓ ' + T('knew') + ' (1)', () => rate(1, true), 'ok', 'k1'), btn('✗ ' + T('didnt') + ' (2)', () => rate(0.3, false), 'bad', 'k2')] : [];
  rateBtns.forEach((b) => b.dataset.rate = '1');
  U.btns.replaceChildren(...rateBtns, btn(T('skip') + ' (Space)', () => ctl.skip?.(), 'ghost', 'skip'));
  setPhase(U, T('sayIt'), 'say');
  if (mode === 'speak') {
    if (!srAvailable()) return fallbackToHands(e, U, T('noSR'));
    const total = promptMs(nWords(s)) * SPEEDUP + 2500;
    setPhase(U, T('listening'), 'mic');
    const L2 = listenSv(total);
    U.btns.replaceChildren(btn(T('done') + ' (Space)', () => { ctl.skip?.(); L2.stop(); }, 'primary', 'skip'));
    const bar2 = U.timer;
    const p = pauseFor(promptMs(nWords(s)) + 2500, bar2); ctl.space = () => { L2.stop(); ctl.skip?.(); };
    L2.result.then(() => ctl.skip?.());
    await p; L2.stop(); const r = await withTimeout(L2.result, 3500) || { alts: [] };
    if (!live()) return null;
    if (r.error) return fallbackToHands(e, U, T('srFail', { e: r.error }));
    const alts = r.alts || []; let best = null;
    for (const a of alts) { const c = checkSentence(D, a, s.sv, { strictOrder: false }); if (!best || c.y > best.c.y) best = { c, a }; }
    heardTxt = best?.a || '';
    y = best ? best.c.y : 0;
    U.extra.replaceChildren(h('div', { class: 'd-heard' }, h('span', { class: 'muted' }, T('heard') + ' '), h('span', { lang: 'sv' }, heardTxt || T('nothing'))),
      best && best.c.ops ? diffView(best.c.ops) : '', ...(best?.c.notes || []).map((n) => h('div', { class: 'small muted' }, n)));
    U.card.classList.add(y >= 0.85 ? 'got' : 'missed'); y >= 0.85 ? sfx.correct() : sfx.soft();
  } else {
    await pauseFor(promptMs(nWords(s)), U.timer); if (!live()) return null;
  }

  // model answer (generated clip), then learner repeats, then once more
  U.timer.style.width = '0%';
  setPhase(U, T('listen'), 'hear');
  U.sv.replaceChildren(sentenceEl(D, s, { sid: s.id }));
  const replay = () => { if (live()) say2(s); };
  U.btns.replaceChildren(...(mode === 'hands' && run.opt.self && y === null ? rateBtns : []), btn('🔁 ' + T('replay') + ' (R)', replay, 'ghost', 'replay'), btn(T('skip') + ' (Space)', () => ctl.skip?.(), 'primary', 'skip'));
  await say2(s); if (!live()) return null;
  ctl.replay = replay;
  setPhase(U, T('repeat'), 'say');
  await pauseFor((900 + 280 * nWords(s)) * PAUSE_X[run.opt.pause], U.timer); if (!live()) return null;
  setPhase(U, T('again'), 'hear'); await say2(s); if (!live()) return null;
  // result window in hands-free with self-rating, or manual advance in the other modes
  if (mode === 'hands') {
    if (run.opt.self && y === null) { setPhase(U, T('knew') + '? 1 / 2', 'rate'); await pauseFor(3200, U.timer); }
    else await pauseFor(600, null);
  } else {
    setPhase(U, T('nextPhrase'), 'rate'); await new Promise((res) => { ctl.skip = res; ctl.space = res; });
  }
  ctl.space = null;
  return { y, explicitEasy: explicitEasy || (y !== null && y >= 0.99), heard: heardTxt };
}

function fallbackToHands(e, U, msg) {
  run.mode = 'hands'; run.notice = msg;
  app.prepend(h('p', { class: 'card note small' }, msg));
  e.apps--; return { retry: true };
}

async function buildUp(e, U, L) {
  const { s } = e; const ch = chunksOf(s); if (!ch) return;
  const back = run.opt.build === 'back'; const live = () => !run.dead && run.cur === e;
  const n = ch.out.length;
  setPhase(U, T('buildUp'), 'build');
  const strip = h('div', { class: 'd-build' }); U.sv.replaceChildren(strip);
  U.btns.replaceChildren(btn(T('skip') + ' (Space)', () => ctl.skip?.(), 'ghost', 'skip'));
  for (let k = 1; k <= n - 1 && live(); k++) {
    const from = back ? n - k : 0; const to = back ? n : k;
    const cur = ch.out.slice(from, to); const addI = back ? from : to - 1;
    const text = cur.map((c) => c.text).join(' ');
    const w0 = ch.out[from].from, w1 = ch.out[to - 1].to;
    strip.replaceChildren(h('div', { class: 'd-bstep' }, h('span', { class: 'muted small' }, `${k}/${n - 1} · ${T('buildAdd')}: `), h('b', { lang: 'sv' }, ch.out[addI].text), h('span', { class: 'muted small' }, ' = ' + glossOf(ch, ch.out[addI].from, ch.out[addI].to, ch.W))));
    U.extra.replaceChildren(h('div', { class: 'd-bsay muted' }, '…'));
    setPhase(U, T('sayIt'), 'say');
    await pauseFor((1000 + 380 * (w1 - w0)) * PAUSE_X[run.opt.pause], U.timer); if (!live()) return;
    U.extra.replaceChildren(h('div', { class: 'd-bsay', lang: 'sv' }, text));
    setPhase(U, T('listen'), 'hear'); await ttsLimited(text); if (!live()) return;
    await pauseFor((500 + 250 * (w1 - w0)) * PAUSE_X[run.opt.pause], null);
  }
  U.extra.replaceChildren(); U.sv.replaceChildren();
}

async function typeFlow(e, U, L, live) {
  const { s } = e;
  setPhase(U, T('typeIt'), 'say');
  const inp = textInput({ placeholder: '…' }); const keys = swedishKeys(inp);
  let resolve; const submitted = new Promise((r) => { resolve = r; });
  const submit = (idk) => resolve(idk ? '' : inp.value);
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); submit(false); } });
  U.extra.replaceChildren(inp, keys);
  U.btns.replaceChildren(btn(T('check') + ' (Enter)', () => submit(false), 'primary', 'check'), btn(T('dontKnow'), () => submit(true), 'ghost', 'idk'));
  if (TEST) U.card.dataset.answer = s.sv;
  inp.focus(); const ans = await submitted; if (!live()) return null;
  const c = checkSentence(D, ans, s.sv, { strictOrder: true });
  U.extra.replaceChildren(h('div', { class: 'fb ' + (c.ok ? 'ok' : c.y >= 0.25 ? 'partial' : 'bad') }, h('b', {}, c.ok ? T('ok') : c.y >= 0.25 ? T('almost') : T('wrong')),
    ans ? diffView(c.ops) : '', ...c.notes.map((n) => h('div', { class: 'small' }, n))));
  U.card.classList.add(c.y >= 0.85 ? 'got' : 'missed'); c.y >= 0.85 ? sfx.correct() : sfx.soft();
  U.sv.replaceChildren(sentenceEl(D, s, { sid: s.id })); setPhase(U, T('listen'), 'hear');
  U.btns.replaceChildren(btn('🔁 ' + T('replay') + ' (R)', () => say2(s), 'ghost', 'replay'), btn(T('next') + ' (Enter)', () => ctl.skip?.(), 'primary', 'next'));
  ctl.replay = () => say2(s);
  say2(s);
  await new Promise((res) => { ctl.skip = res; ctl.space = res; setTimeout(() => document.addEventListener('keydown', onEnter), 80); function onEnter(ev) { if (ev.key === 'Enter') { document.removeEventListener('keydown', onEnter); res(); } } });
  ctl.space = null;
  return { y: c.y, explicitEasy: c.y >= 0.99 };
}

// ---------- session ----------
function afterPhrase(e, out) {
  const { s } = e; const y = out.y;
  const ok = y === null ? null : y >= 0.85;
  // model updates
  if (y !== null) {
    if (e.target.kind === 'l') record(D, 'l:' + e.target.id, y, { act: 'translate', sentenceId: s.id });
    else record(D, 'g:' + e.target.id, y, { act: 'translate', sentenceId: s.id });
    for (const g of s.g) if (!(e.target.kind === 'g' && e.target.id === g) && D.G.has(g)) record(D, 'g:' + g, y, { act: 'translate', primary: false });
  }
  const st = state.sent[s.id] || (state.sent[s.id] = { n: 0, ok: 0 }); st.n++; if (ok) st.ok++; st.last = Date.now();
  const R = run.res.get(e.key) || run.res.set(e.key, { e, n: 0, ok: 0, rated: 0 }).get(e.key);
  R.n++; if (ok) R.ok++; if (y !== null) R.rated++;
  // graduated interval recall: return after ~3, ~8, ~20 phrases
  if (ok === false) { e.c = Math.max(0, e.c - 1); if (e.apps < 7) insert(e, GAPS[0]); }
  else {
    e.c++;
    const easy = ok && out.explicitEasy && e.apps >= 2;
    if (e.c <= GAPS.length && !easy) insert(e, GAPS[e.c - 1]);
  }
}
function insert(e, gap) { run.queue.splice(Math.min(gap - 1, run.queue.length), 0, e); }

async function session(opt) {
  stop(); unlock();
  app.replaceChildren(h('p', { class: 'muted center' }, T('loading')));
  const gloss = getSettings().gloss;
  const count = Math.round(opt.len * 1.4) + 2;
  const items = buildSession(D, Q.get('n') ? +Q.get('n') : count, gloss);
  if (!items.length) { app.replaceChildren(h('p', { class: 'card note' }, T('empty')), h('a', { class: 'btn', href: './' }, T('home'))); return; }
  const r = run = { opt, mode: opt.mode, dead: false, queue: items.map((x, i) => ({ s: x.s, target: x.target, key: x.s.id, apps: 0, c: 0 })), res: new Map(), t0: Date.now(), cur: null, done: 0 };
  const limit = (Q.get('sec') ? +Q.get('sec') : opt.len * 60) * 1000;
  while (!r.dead && r.queue.length) {
    if (Date.now() - r.t0 > limit) break;
    const e = r.queue.shift(); r.cur = e;
    const ts = Date.now(); let out = null;
    try { out = await playPhrase(e); } catch (err) { console.error('drill phrase failed', err); out = null; }
    stop(); closePopup(); ctl.skip = ctl.space = ctl.rate = ctl.replay = null;
    if (r.dead) break;
    if (out && out.retry) { r.queue.unshift(e); continue; }
    if (!out) continue;
    addTime(Math.min(120, (Date.now() - ts) / 1000));
    afterPhrase(e, out); r.done++;
    bar.style.width = Math.min(100, Math.round(((Date.now() - r.t0) / limit) * 100)) + '%';
  }
  finish();
}

function finish() {
  if (!run || run.finished) return; const r = run; r.dead = true; r.finished = true; stop();
  const secs = Math.round((Date.now() - r.t0) / 1000); const rows = [...r.res.values()];
  state.hist.push({ at: Date.now(), n: r.done, sec: secs, mode: r.mode }); state.hist = state.hist.slice(-60);
  state.prefs = { ...state.prefs, ...r.opt }; saveState(state);
  sfx.done(); bar.style.width = '100%';
  const ru = getSettings().ui === 'ru';
  const wordsL = []; const gramL = new Map();
  for (const x of rows) {
    if (x.e.target.kind === 'l') wordsL.push(h('li', {}, h('b', { lang: 'sv' }, D.L.get(x.e.target.id)?.l), ` ${x.ok}/${x.n} `, h('span', { class: 'muted', lang: 'sv' }, x.e.s.sv)));
    else { const g = D.G.get(x.e.target.id); const k = ru ? g.ru : g.en; const o = gramL.get(k) || { n: 0, ok: 0 }; o.n += x.n; o.ok += x.ok; gramL.set(k, o); }
  }
  const okN = rows.filter((x) => x.ok === x.n).length;
  app.replaceChildren(h('section', { class: 'summary' },
    h('h2', {}, '🎧 ' + T('sumTitle')),
    rows.length ? h('ul', { class: 'stats' }, h('li', {}, T('sumPhrases', { n: rows.length }) + ' · ' + T('sumTime', { n: Math.max(1, Math.round(secs / 60)) })),
      h('li', {}, '✓ ' + T('sumKnew', { n: okN }) + ' · ' + T('sumHard', { n: rows.length - okN }))) : h('p', {}, T('sumNone')),
    wordsL.length ? h('div', {}, h('h3', {}, T('sumWords')), h('ul', { class: 'd-list' }, wordsL)) : null,
    gramL.size ? h('div', {}, h('h3', {}, T('sumGrammar')), h('ul', { class: 'd-list' }, [...gramL].map(([k, o]) => h('li', {}, h('b', {}, k), ` ${o.ok}/${o.n}`)))) : null,
    r.opt.mode === 'hands' ? h('p', { class: 'muted small' }, T('recorded')) : null,
    h('div', { class: 'row center' }, h('a', { class: 'btn', href: './' }, T('home')), h('a', { class: 'btn primary', href: 'drill.html' }, T('again2')))));
}

// ---------- start screen ----------
function startScreen() {
  const P = { mode: 'hands', len: 10, pause: 'normal', build: 'fwd', self: true, ...state.prefs };
  if (Q.get('mode')) P.mode = Q.get('mode');
  const radio = (name, val, label, desc) => h('label', { class: 'd-opt' + (P[name] === val ? ' on' : '') },
    h('input', { type: 'radio', name, value: val, checked: P[name] === val, onchange: () => { P[name] = typeof P[name] === 'number' ? +val : val; sync(); } }),
    h('span', {}, h('b', {}, label), desc ? h('small', { class: 'muted' }, desc) : null));
  const sync = () => root.querySelectorAll('.d-opt').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
  const root = h('section', { class: 'd-start' },
    h('h2', {}, '🎧 ' + T('title')), h('p', { class: 'muted' }, T('intro')),
    h('h3', {}, T('mode')),
    h('div', { class: 'd-grid' }, radio('mode', 'hands', T('mHands'), T('mHandsD')), radio('mode', 'speak', T('mSpeak'), T('mSpeakD')), radio('mode', 'type', T('mType'), T('mTypeD'))),
    h('h3', {}, T('length')), h('div', { class: 'd-grid row3' }, [5, 10, 15].map((n) => radio('len', n, T('min', { n })))),
    h('h3', {}, T('pause')), h('div', { class: 'd-grid row3' }, radio('pause', 'short', T('pShort')), radio('pause', 'normal', T('pNormal')), radio('pause', 'long', T('pLong'))),
    h('h3', {}, T('build')), h('div', { class: 'd-grid row3' }, radio('build', 'off', T('bOff')), radio('build', 'fwd', T('bFwd')), radio('build', 'back', T('bBack'))),
    h('label', { class: 'd-chk' }, h('input', { type: 'checkbox', checked: P.self, onchange: (e) => { P.self = e.target.checked; } }), ' ' + T('selfRate')),
    h('button', { class: 'btn primary huge', id: 'go', onclick: () => session({ ...P, len: +P.len }) }, '▶ ' + T('start')),
    h('p', { class: 'muted small center' }, T('keys')));
  app.replaceChildren(root);
  if (Q.get('autostart')) session({ ...P, len: +P.len });
}

// ---------- keyboard + exit ----------
document.addEventListener('keydown', (ev) => {
  if (!run || run.dead || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.matches?.('input,textarea')) return;
  if (ev.key === ' ') { ev.preventDefault(); (ctl.space || ctl.skip)?.(); }
  else if (ev.key === '1') ctl.rate?.(1, true);
  else if (ev.key === '2') ctl.rate?.(0.3, false);
  else if (ev.key.toLowerCase() === 'r') ctl.replay?.();
});
document.getElementById('exit').addEventListener('click', () => { if (run && !run.finished) { run.dead = true; ctl.skip?.(); ctl.space?.(); finish(); } else location.href = './'; });
window.addEventListener('pagehide', () => stop());

(async function main() {
  app.replaceChildren(h('p', { class: 'muted center' }, T('loading')));
  D = await loadData(); setManifest(D.has); state = loadState();
  document.addEventListener('pointerdown', unlock, { once: true });
  startScreen();
})().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
