// The typing game (port of the Anki template "Subtitle Hero v2"): type the first letter of every word, "key" words in full,
// common words free on long lines, accent-tolerant, physical-key mapping, adaptive per-line level, combo/fever/score/stars.
import { h, testAnswer } from '../core/ui.js';
import { getSettings } from '../core/storage.js';
import { tr } from './strings.js';
import { cfg } from './store.js';

export const CFG = {
  freeAbove: 8,        // lines longer than this: very common little words are given for free (normal difficulty)
  fullTypeUpTo: 4,     // lines with <= this many words: type every non-common word fully
  keyWordsMid: 2,      // 5-12 words: key words typed fully (the rest: first letter only)
  keyWordsLong: 1,     // > 12 words
  replayAfter: 2,      // wrong tries on one spot -> slow replay
  autoRevealAfter: 3,  // wrong tries on one spot -> revealed for you
  idleReplay: 7,       // seconds without progress -> audio replays
};
export const COMMON = new Set(('och i att det som en på är av för med till den har de inte om ett han men var jag sig från vi så kan man när år hon under också efter eller nu sin där vid mot ska skulle kommer ut får finns vara bara hade alla mycket än här då sedan över blir upp blev även vad få vill mer du dig mig er oss dem ni min din mitt ditt ju väl nog dom va ja nej hur vem vilken vilket detta denna dessa sitt sina mina dina').split(' '));
const PHYS = { BracketLeft: 'å', Semicolon: 'ö', Quote: 'ä', Space: ' ', Minus: '-' };
const low = (c) => c.toLocaleLowerCase();
const base = (c) => low(c).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const isL = (c) => /[\p{L}\p{N}]/u.test(c);
const ONLY = /[^\p{L}\p{N}]/gu;

export function tokenize(text) {
  const toks = []; const re = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/gu; let m, last = 0;
  while ((m = re.exec(text))) { if (m.index > last) toks.push({ t: text.slice(last, m.index) }); toks.push({ t: m[0], w: true, pos: m.index }); last = m.index + m[0].length; }
  if (last < text.length) toks.push({ t: text.slice(last) });
  return toks;
}
function phys(e) {
  if (!cfg().phys || !e.code || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.key === 'Process' || e.key === 'Unidentified') return null;
  let m = /^Key([A-Z])$/.exec(e.code); if (m) return m[1].toLowerCase();
  m = /^Digit(\d)$/.exec(e.code); if (m && !e.shiftKey) return m[1];
  return PHYS[e.code] || null;
}
let actx = null;
export function beep(f, d, type = 'square', vol = 0.05) {
  if (!cfg().sound || getSettings().muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    actx = actx || new AC(); if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime; o.type = type;
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + d); } else o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d);
  } catch { /* no audio */ }
}
export const diffName = (lv) => tr('diff' + (lv + 1));

/**
 * o: {text, key, level, variant:'listen'|'translate', prompt, meaning, replay(slow), onFinish(res), onBad(), onSave(), toast(msg)}
 * res: {stars, ease, skipped, toks, n, mistakes, accents, hints, clue, pts, t, level, newLevel, key, text, trouble:[{w,why,pos}]}
 */
export function createGame(root, o) {
  const listen = (o.variant || 'listen') === 'listen';
  const text = o.text; const level = o.level ?? (listen ? 0 : -1);
  const toks = tokenize(text); const words = toks.filter((x) => x.w); const nW = words.length;
  words.forEach((w) => { w.lc = low(w.t); w.st = ''; w.mode = 'first'; w.p = 0; w.ls = []; w.wrong = 0; w.acc = 0; w.common = COMMON.has(w.lc); });
  const freeAbove = level <= -1 ? 4 : level >= 1 ? 999 : CFG.freeAbove;
  if (nW > freeAbove && words.filter((w) => !w.common).length >= 3) words.forEach((w) => { if (w.common) { w.mode = 'given'; w.st = 'given'; } });
  const cand = words.filter((w) => w.mode !== 'given' && !w.common && w.t.length > 1);
  let nKey = nW <= CFG.fullTypeUpTo ? cand.length : nW <= 12 ? CFG.keyWordsMid : CFG.keyWordsLong;
  if (level <= -1) nKey = nW <= CFG.fullTypeUpTo ? Math.min(1, cand.length) : Math.max(0, nKey - 1);
  if (level === 1) nKey += 1;
  if (level >= 2) nKey = nW <= 12 ? cand.length : nKey + 3;
  cand.slice().sort((a, b) => b.t.length - a.t.length + (Math.random() - 0.5) * 2).slice(0, nKey).forEach((w) => { w.mode = 'key'; });
  let active = words.filter((w) => w.mode !== 'given');
  if (!active.length && words.length) { words[0].mode = 'key'; words[0].st = ''; active = [words[0]]; }

  // ---------- DOM ----------
  const el = {};
  const btn = (id, ico, label, fn, cls) => (el[id] = h('button', { type: 'button', class: 'dk-tb ' + (cls || ''), onmousedown: (e) => e.preventDefault(), onclick: (e) => { e.stopPropagation(); fn(); focusIn(); } }, h('span', {}, ico), h('small', {}, label)));
  el.score = h('b', {}, '0'); el.mult = h('span', {}, 'x1.0'); el.fever = h('i', {});
  el.line = h('div', { class: 'dk-line', lang: 'sv' }); el.msg = h('div', { class: 'dk-msg', html: tr('initMsg') });
  el.acc = h('div', { class: 'dk-acc' }); el.clue = h('div', { class: 'dk-clue', hidden: true }, '💬 ' + (o.meaning || ''));
  el.input = h('input', { class: 'dk-in', type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'typing' });
  el.input.value = ' ';
  const player = listen ? h('div', { class: 'dk-player' }, btn('play', '▶', tr('replay'), () => replay(false), 'big'), btn('slow', '🐢', tr('slow'), () => replay(true), 'big')) : null;
  const prompt = !listen ? h('div', { class: 'dk-prompt' }, o.prompt || '') : null;
  const tools = h('div', { class: 'dk-tools' },
    btn('word', '🔍', tr('word'), () => { el.word.classList.remove('nudge'); help(cur(), false); }),
    o.meaning ? btn('meanb', '💬', tr('meaning'), showClue) : null,
    btn('save', '⭐', tr('saveLine'), saveLine),
    btn('skip', '⏭', tr('justListen'), skip),
    btn('bad', '⚑', tr('badLine'), () => o.onBad?.()));
  const diff = h('span', { class: 'dk-diff l' + (level + 1) }, diffName(level));
  const box = h('div', { class: 'dk-game ' + (listen ? 'listen' : 'translate') },
    h('div', { class: 'dk-hud' }, h('span', { class: 'dk-task' }, tr(listen ? 'taskListen' : 'taskTrans')), diff,
      h('span', { class: 'dk-sc' }, el.score, ' ', h('small', {}, tr('pts'))), h('span', { class: 'dk-fv' }, h('span', { class: 'bar' }, el.fever), el.mult)),
    prompt, player, el.line, el.clue, el.msg, el.acc, tools, h('div', { class: 'dk-keys', html: tr('keys') }), el.input);
  root.replaceChildren(box);
  testAnswer(box, text);

  toks.forEach((tk) => { const e = h('span', {}); if (!tk.w) { e.className = 'dk-p'; e.textContent = tk.t; } else tk.el = e; el.line.append(e); });
  const skipPunct = (w) => { while (w.mode === 'key' && w.p < w.t.length && !isL(w.t[w.p])) { w.ls.push('auto'); w.p++; } };
  active.forEach(skipPunct);
  let ai = 0, combo = 0, score = 0, mistakes = 0, accents = 0, hints = 0, done = false, destroyed = false, skipped = false, clue = false, lastKey = 0, armSkip = 0;
  let lastProg = Date.now(), idleStage = 0; const t0 = Date.now();
  const revealAfter = listen ? CFG.autoRevealAfter : 2;
  const cur = () => active[ai];
  function paintWord(w) {
    const e = w.el; const isCur = w === cur() && !done;
    e.className = 'dk-w ' + (w.mode === 'key' ? 'kw' : w.mode) + (w.st ? ' ' + w.st : '') + (isCur ? ' cur' : '');
    if (w.mode === 'given' || w.st) { e.textContent = w.t; return; }
    if (w.mode === 'key') e.replaceChildren(...[...w.t].map((c, i) => (i < w.p ? h('i', { class: w.ls[i] }, c) : isL(c) ? h('i', { class: 'blank' }) : h('i', { class: 'auto' }, c))));
    else e.replaceChildren(h('i', { class: 'blank first' }), h('em', {}, '•'.repeat(Math.min(w.t.length - 1, 12))));
  }
  const paintAll = () => words.forEach(paintWord);
  paintAll();
  const accents_ = []; active.forEach((w) => [...(w.mode === 'key' ? w.t : w.t[0])].forEach((c) => { const l = low(c); if (base(l) !== l && !accents_.includes(l)) accents_.push(l); }));
  accents_.forEach((c) => el.acc.append(h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: (e) => { e.preventDefault(); feed(c); focusIn(); } }, c)));

  const msg = (t, cls) => { el.msg.innerHTML = t; el.msg.className = 'dk-msg' + (cls ? ' ' + cls : ''); };
  const mult = () => 1 + Math.min(combo, 20) * 0.1;
  function pop(node, t) { const r = node.getBoundingClientRect(); const d = h('div', { class: 'dk-pop' }, t); d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + 'px'; document.body.append(d); setTimeout(() => d.remove(), 900); }
  function hudLive() { el.score.textContent = score; el.mult.textContent = 'x' + mult().toFixed(1); el.fever.style.width = Math.min(100, combo * 10) + '%'; box.classList.toggle('fever', combo >= 8); }
  function gain(node, pts) { const p = Math.round(pts * mult()); score += p; pop(node, '+' + p); hudLive(); }
  function advance() { lastProg = Date.now(); idleStage = 0; ai++; if (ai >= active.length) finish(); else paintAll(); }
  function shake(node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
  const freeAfter = (w) => { let k = w ? words.indexOf(w) + 1 : 0, t = ''; while (k < words.length && words[k].mode === 'given') { t += words[k].t.replace(ONLY, ''); k++; } return t; };
  let tail = freeAfter(null);
  function replay(slow) {
    if (!listen || destroyed) return;
    o.replay?.(!!slow); const b = slow ? el.slow : el.play; if (b) { b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }
  }

  function feed(ch) {
    if (ch === ' ' || done || destroyed || !isL(ch)) return;
    const w = cur(); if (!w) return; lastKey = Date.now();
    const want = w.mode === 'key' ? w.t[w.p] : w.t[0];
    const exact = low(ch) === low(want), near = !exact && base(ch) === base(want);
    if (tail) { const tl = base(ch) === base(tail[0]); if (tl && !exact && !near) { tail = tail.slice(1); return; } if (!tl) tail = ''; }
    if (exact || near) {
      combo++; if (near) { accents++; w.acc++; msg(tr('almost', { c: want }), 'warn'); }
      if (w.mode === 'key') {
        w.ls.push(near ? 'accent' : 'ok'); w.p++; skipPunct(w); beep(700 + w.p * 40, 0.04, 'square', 0.03);
        if (w.p >= w.t.length) { tail = freeAfter(w); w.st = w.ls.includes('hint') ? 'hint' : w.ls.includes('accent') ? 'accent' : 'ok'; gain(w.el, 15 + w.t.length * 2); beep([800, 1600], 0.12, 'square', 0.04); advance(); }
        else { paintWord(w); hudLive(); }
      } else { w.st = near ? 'accent' : 'ok'; tail = w.t.slice(1).replace(ONLY, '') + freeAfter(w); beep(600 + (combo % 8) * 80, 0.06, 'triangle', 0.04); gain(w.el, 10); advance(); }
      if (!near && combo && combo % 10 === 0) o.toast?.('🔥 ' + tr('combo', { n: combo }));
    } else {
      combo = 0; mistakes++; w.wrong++; hudLive(); shake(w.el); beep([220, 110], 0.14, 'sawtooth', 0.05);
      box.classList.remove('jolt'); void box.offsetWidth; box.classList.add('jolt');
      if (w.wrong >= revealAfter) { help(w, true); return; }
      if (w.wrong === CFG.replayAfter && listen) { replay(true); msg(tr('listenSlow') + ' 🐢', 'warn'); }
      else msg(tr(w.mode === 'key' ? 'notLetter' : listen ? 'notWord' : 'notWordTr'), 'bad');
    }
  }
  function help(w, auto) {
    if (!w || done) return;
    w.hint = true;
    if (w.mode === 'key' && auto) {
      w.ls.push('hint'); w.p++; w.wrong = 0; skipPunct(w); hints += 0.34; msg(tr('helpLetter', { c: w.t[w.p - 1] }), 'help');
      if (w.p >= w.t.length) { w.st = 'hint'; tail = freeAfter(w); hints += 0.66; advance(); } else paintWord(w);
      return;
    }
    w.st = 'hint'; tail = freeAfter(w); hints++; combo = 0; hudLive(); msg(auto ? tr('helpWord', { w: w.t }) : tr('revealed'), 'help'); beep(660, 0.1, 'triangle', 0.04); advance();
  }
  function finish() {
    done = true; paintAll();
    const n = active.length; let stars;
    if (skipped || hints >= Math.max(1, n / 2)) stars = 0;
    else if (!mistakes && !hints && !accents && !clue) stars = 3;
    else if (hints < 1 && mistakes + accents <= Math.max(2, Math.round(n / 5))) stars = 2;
    else stars = 1;
    const ease = skipped ? 3 : stars === 0 ? 1 : stars === 1 ? 2 : 3;
    const el_ = (Date.now() - t0) / 1000, par = 4 + n * 1.2;
    if (!skipped) score += Math.max(0, Math.round(40 * (1 - Math.max(0, el_ - par) / (par * 2))));
    const trouble = skipped ? [] : active.filter((w) => w.hint || w.wrong >= 2 || w.acc).map((w) => ({ w: w.t, pos: w.pos, why: w.hint ? 'revealed' : w.wrong >= 2 ? 'misheard' : 'accent' }));
    const newLevel = skipped ? level : stars === 3 ? Math.min(2, level + 1) : stars <= 1 ? Math.max(-1, level - 1) : level;
    const res = { variant: o.variant || 'listen', toks: toks.map((t) => (t.w ? { t: t.t, w: 1, pos: t.pos, mode: t.mode, st: t.st || 'miss' } : { t: t.t })),
      stars, ease, pts: skipped ? 0 : score, mistakes, accents, hints: Math.round(hints), clue, skipped, n, t: el_, key: o.key, level, newLevel, text, trouble };
    box.classList.add('done', skipped ? 'skip' : stars >= 2 ? 'win' : 'meh');
    if (skipped) msg(tr('fullLine'));
    else { msg('🎬 ' + tr(stars === 3 ? 'cutPerfect' : 'cutWrap'), 'good'); [0, 100, 200, 300].forEach((d, k) => setTimeout(() => beep(500 + k * 200, 0.1, 'square', 0.045), d)); }
    try { el.input.blur(); } catch { /* */ }
    setTimeout(() => { if (!destroyed) o.onFinish?.(res); }, skipped ? 400 : 750);
  }
  function showClue() { if (clue || done || !o.meaning) return; clue = true; el.clue.hidden = false; if (el.meanb) el.meanb.disabled = true; msg(tr('clueShown'), 'help'); }
  function saveLine() { o.onSave?.(); o.toast?.('📒 ' + tr('lineSaved')); }
  function skip() {
    if (done) return;
    if (Date.now() > armSkip) { armSkip = Date.now() + 2500; el.skip.lastChild.textContent = tr('sure') + ' ' + tr('tapAgain'); setTimeout(() => { if (el.skip) el.skip.lastChild.textContent = tr('justListen'); }, 2500); return; }
    skipped = true; active.forEach((w) => { if (!w.st) w.st = 'skip'; }); finish();
  }

  // ---------- keyboard ----------
  function focusIn() { try { el.input.focus({ preventScroll: true }); } catch { /* */ } }
  function onKey(e) {
    if (done || destroyed) return;
    const t = e.target;
    if (t !== el.input && t.matches?.('input:not([type=checkbox]):not([type=file]):not([type=radio]), textarea, select, [contenteditable]')) return;
    if (document.querySelector('.dk-modal:not([hidden])')) return;
    if (e.key === 'Tab') { e.preventDefault(); help(cur(), false); return; }
    if (e.key === 'F1') { e.preventDefault(); showClue(); return; }
    if (e.key === 'F2') { e.preventDefault(); saveLine(); return; }
    if (e.key === 'F4' || (e.ctrlKey && (e.key === 'b' || e.key === 'B'))) { e.preventDefault(); o.onBad?.(); return; }
    if (e.key === 'Escape') { e.preventDefault(); skip(); return; }
    if (e.code === 'Space') {
      e.preventDefault();
      if (listen) { if (e.shiftKey) replay(true); else if (Date.now() - lastKey > 900) replay(false); }
      return;
    }
    const ch = phys(e); if (ch) { e.preventDefault(); feed(ch); }
  }
  document.addEventListener('keydown', onKey);
  el.input.addEventListener('input', () => { const v = el.input.value; if (v.length > 1 && v[0] === ' ') [...v.slice(1)].forEach(feed); else if (v.length) feed(v.slice(-1)); el.input.value = ' '; });
  el.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  box.addEventListener('click', (e) => { if (!e.target.closest('button')) focusIn(); });
  setTimeout(focusIn, 120);
  const timer = setInterval(() => {
    if (done || destroyed) return; const idle = (Date.now() - lastProg) / 1000;
    if (idle > CFG.idleReplay && idleStage < 1) { idleStage = 1; if (listen) { replay(false); msg(tr('listenAgain') + ' 🎧', 'warn'); } else msg(tr('thinkReveal') + ' 🔍', 'help'); }
    if (idle > CFG.idleReplay * 2 && idleStage < 2) { idleStage = 2; el.word.classList.add('nudge'); msg(tr('stuck') + ' 🔍', 'help'); }
  }, 500);
  hudLive();
  return {
    feed, replay, focus: focusIn, el: box, isDone: () => done,
    destroy() { destroyed = true; clearInterval(timer); document.removeEventListener('keydown', onKey); },
  };
}
