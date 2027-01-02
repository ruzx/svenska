// Audiobook page. A chapter: about a minute of words, the story without interruptions (you only mark where you got lost), then the marked
// places slowly with English and some questions. The best sentences come back on later days: in Listen → Sentences, or here for your own books
// (own.js: name.mp3 + name.srt + name.en.srt from your device).
import { loadData } from '../core/data.js';
import { setManifest } from '../core/audio.js';
import { addTime, model, save } from '../core/model.js';
import { h, L1, sentenceEl, closePopup } from '../core/ui.js';
import { today } from '../core/storage.js';
import { applyI18n } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { loadEnglish } from '../listen/clips.js';
import { loadState, saveState, heard } from '../listen/programs.js';
import { silence, toBlob } from '../listen/mp3.js';
import { loadBooks, recorded } from './shared.js';
import { siteSource, wordsFor, wordSteps, storySteps, afterSteps, reviewSteps, goodSentences, helpLines } from './tracks.js';
import { listOwn, openFiles, ownSource, removeOwn, addWord } from './own.js';
import { reader } from './reader.js';
import { T, title } from './strings.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); const bar = document.getElementById('bar');
const DAY = 864e5, LATE = 1.5, QUICK = 2500;          // a press this soon (s) after a sentence began means the one before; pause + play within QUICK ms = mark
const audio = new Audio(); audio.preload = 'auto'; audio.preservesPitch = true;
const aside = new Audio();                                  // the English of a hard line, between the lines of your own file
let D; let site; let books; let run = null;
const sid = (c, i) => (c.own ? `${c.id}_${i}` : `bk_${c.id}_${i}`);          // name of a sentence in the review plan (store 'listen')
const source = (b, c) => (c.own ? ownSource(D, b, c) : siteSource(c));
const dueIn = (c) => { const st = loadState(); return c.s.map((_, i) => i).filter((i) => (st.sent[sid(c, i)]?.due ?? Infinity) <= Date.now()); };

/** Progress is in the learner model, so Export includes it: {prefs, ch: {id: {at, marks, words, done}}} */
const mem = () => { const m = model(); m.book ??= {}; m.book.prefs ??= {}; m.book.ch ??= {}; return m.book; };
const chMem = (c) => (mem().ch[c.id] ??= { at: 0, marks: [], done: 0 });

// ---------- a soft tick says "marked" when the screen is off
const tick = (() => {
  const n = 2400; const b = new DataView(new ArrayBuffer(44 + n * 2)); const s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 24000, true); b.setUint32(28, 48000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, 9000 * Math.sin((2 * Math.PI * 880 * i) / 24000) * Math.exp(-i / 500), true);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); return () => { a.currentTime = 0; a.play().catch(() => {}); };
})();

// ---------- start screen
let said = null;                                       // what happened to the files that were opened
function start() {
  run = null; bar.style.width = '0%';
  const P = { words: true, summaries: false, speed: 1, help: 0, helpAt: 'after', enSpeed: 1, readEn: 'hard', ...mem().prefs };
  const check = (k) => h('label', { class: 'b-check' }, h('input', { type: 'checkbox', name: k, checked: P[k], onchange: (e) => { P[k] = e.target.checked; mem().prefs = { ...P }; save(); } }), h('span', {}, h('b', {}, T(k)), h('br'), h('small', { class: 'muted' }, T(k + 'D'))));
  const input = h('input', { type: 'file', id: 'files', multiple: true, hidden: true, onchange: async () => { if (!input.files.length) return; openB.disabled = true; openB.textContent = T('opening');
    try { said = await openFiles(D, [...input.files]); } catch (e) { console.warn('open', e); said = { added: [], problems: [{ key: 'openFailed', name: '' }] }; } await load(); start(); } });
  const openB = h('button', { class: 'btn', id: 'open', onclick: () => input.click() }, '📂 ' + T('open'));
  const chapter = (b, c, n) => {
    const m = chMem(c); const ok = c.own || recorded(c); const due = c.own ? dueIn(c) : []; const shown = b.ch.length > 1 || c.title !== b.title;
    return h('div', { class: 'b-chapter', 'data-ch': c.id }, h('div', { class: 'b-ch' }, shown ? h('h3', {}, c.own ? T('part', { n: n + 1 }) : [`${n + 1}. `, h('span', { lang: 'sv' }, c.title)]) : null,
      h('span', { class: 'muted small' }, [c.own ? T('min', { m: Math.max(1, Math.round((c.t1 - c.t0) / 60)) }) : title(c), c.lv, m.done ? T('heardN', { n: m.done }) : null].filter(Boolean).join(' · '))),
      ok ? h('div', { class: 'row end' }, due.length ? h('button', { class: 'btn review', onclick: () => prepare(b, c, P, { review: due }) }, '🔁 ' + T('review', { n: due.length })) : null,
        h('button', { class: 'btn read', onclick: () => reader(app, D, b, c, P, { at: m.at, listen: (i) => prepare(b, c, P, i > 0 ? { at: i } : {}), back: start, remember: () => { mem().prefs = { ...P }; save(); },
          track: async () => { const src = await source(b, c); return c.own ? src.story() : src.join([{ gap: 0.3, phase: 'note' }, ...storySteps(src, c, false)]); } }) }, '📖 ' + T('readIt')),
        m.at > 0 ? h('button', { class: 'btn go-on', onclick: () => prepare(b, c, P, { at: m.at }) }, '▶ ' + T('goOn')) : null,
        h('button', { class: 'btn primary go', onclick: () => { m.marks = []; m.at = 0; prepare(b, c, P, {}); } }, '▶ ' + T(m.at > 0 ? 'fromStart' : 'play')))
        : h('p', { class: 'muted' }, T('noAudio')));
  };
  const pick = (k, opts) => h('select', { name: k, 'aria-label': T(k), onchange: (e) => { const v = e.target.value; P[k] = /^\d+(\.\d+)?$/.test(v) ? +v : v; mem().prefs = { ...P }; save(); } },
    opts.map(([v, t]) => h('option', { value: v, selected: P[k] === v }, t)));
  const help = h('div', { class: 'b-help' }, h('b', {}, T('help')), h('br'), h('small', { class: 'muted' }, T('helpD')),
    h('div', { class: 'row' }, pick('help', [[0, T('helpOff')], ...[2, 3, 4, 5].map((n) => [n, T('helpN', { n })])]), pick('helpAt', [['after', T('helpAfter')], ['before', T('helpBefore')]]),
      h('label', { class: 'muted small' }, T('enSpeed') + ' ', pick('enSpeed', [1, 1.15, 1.3, 1.5].map((x) => [x, x + '×'])))));
  const remove = (b) => { const x = h('button', { class: 'link small', onclick: async () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = T('sure'); return; } await removeOwn(b); await load(); start(); } }, T('remove')); return x; };
  app.replaceChildren(h('section', { class: 'l-start' }, h('h2', {}, '🎧 ' + T('title')), h('p', { class: 'muted' }, T('intro')),
    h('ol', { class: 'b-steps' }, [1, 2, 3, 4].map((n) => h('li', {}, T('step' + n)))),
    said ? h('div', { class: 'card note', id: 'said' }, said.added.map((x) => h('p', {}, '✓ ' + T('added', { name: x }))), said.problems.map((x) => h('p', {}, '! ' + T(x.key, { name: x.name })))) : null,
    books.map((b) => h('section', { class: 'card', 'data-book': b.id }, h('h2', { lang: 'sv' }, b.title), h('p', { class: 'muted' }, [title(b), b.by, b.own ? T('own') : null].filter(Boolean).join(' · ')), b.ch.map((c, n) => chapter(b, c, n)), b.own ? remove(b) : null)),
    h('section', { class: 'card' }, h('h3', {}, T('ownH')), h('p', {}, T('ownD')), h('ul', {}, [1, 2, 3].map((n) => h('li', {}, T('own' + n)))), openB, input, h('p', { class: 'muted small' }, T('ownPrivate'))),
    h('div', { class: 'card' }, check('words'), check('summaries'), help)));
  said = null; window.scrollTo(0, 0);
}
async function load() {
  const own = await listOwn(); own.forEach((b) => b.lex?.forEach((x) => addWord(D, x)));
  books = [...own.sort((a, b) => b.added - a.added), ...site];
}

async function prepare(b, c, P, { at, review }) {
  audio.onended = audio.onplay = audio.onpause = audio.ontimeupdate = null;
  audio.src = URL.createObjectURL(toBlob([silence(0.3)])); audio.play().catch(() => {});      // phones only allow sound that starts with a tap
  const fill = h('div', {}); app.replaceChildren(h('section', { class: 'card center' }, h('p', {}, T('preparing')), h('div', { class: 'pbar' }, fill)));
  const onProgress = (x) => { fill.style.width = Math.round(x * 100) + '%'; };
  try {
    const src = await source(b, c); const words = P.words && !review ? wordsFor(D, c, src) : []; const before = at > 0 ? [] : wordSteps(src, words); const lead = { gap: 0.8, phase: 'note' };
    let help = review ? new Set() : helpLines(D, c, src, P.help); const tracks = {};
    if (review) tracks.review = await src.join([lead, ...reviewSteps(src, review.slice(0, 15))], onProgress);
    else if (c.own) {
      if (before.length) tracks.words = await src.join([lead, ...before], onProgress);
      const voiced = new Set([...help].filter((i) => src.en(i)));                                // English clips from my_book.bat: one track with them
      if (voiced.size) { help = voiced; tracks.story = await src.storyWith(voiced, P.helpAt, onProgress); } else tracks.story = src.story();
    }
    else tracks.story = await src.join([lead, ...before, ...storySteps(src, c, P.summaries, help, P.helpAt)], onProgress);
    player(b, c, src, P, words, tracks, at, help);
  } catch (e) { console.warn('book', e); app.replaceChildren(h('p', { class: 'card note' }, T('failed')), h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: start }, '↺'))); }
}

// ---------- player
function player(b, c, src, P, words, tracks, at, help = new Set()) {
  const ss = c.s; const m = chMem(c); const marks = new Set(m.marks);
  const first = ['words', 'review', 'story'].find((k) => tracks[k]); const link = (t) => (t.url ??= URL.createObjectURL(t.blob)); link(tracks[first]);
  const r = run = { stage: first, track: tracks[first], i: 0, shown: null, played: 0, over: false, after: null, afterFor: '' };
  const phase = h('div', { class: 'l-phase' }); const sv = h('div', { class: 'l-sv' }); const en = h('p', { class: 'l-en' }); const time = h('span', { class: 'muted small' });
  const playB = h('button', { class: 'btn primary l-play', onclick: () => toggle() }, '▶'); const list = h('ul', { class: 'b-list' });
  const markB = h('button', { class: 'btn b-mark', id: 'mark', onclick: () => mark() }, '📍 ' + T('mark'));
  const next = h('button', { class: 'btn', title: T('forward'), 'aria-label': T('forward'), onclick: () => forward() }, '⏭');
  const hint = h('p', { class: 'muted small center' }, T('lock')); const helpNote = help.size ? h('p', { class: 'muted small center', id: 'helpN' }, T('helpOn', { n: help.size })) : null; const skip = h('button', { class: 'link', id: 'skip', onclick: () => advance(true) }, T('skip'));
  const speed = h('select', { 'aria-label': T('speed'), onchange: (e) => { P.speed = +e.target.value; mem().prefs = { ...P }; save(); rate(); } }, [0.75, 0.85, 0.9, 1, 1.1].map((v) => h('option', { value: v, selected: v === P.speed }, `${v}×`)));
  const dl = h('a', { class: 'btn', id: 'save', download: `${c.id}-${today()}.mp3`, href: r.track.url }, '⬇ ' + T('save', { mb: (r.track.blob.size / 1e6).toFixed(1) }));
  app.replaceChildren(...[h('p', { class: 'muted small center', lang: 'sv' }, b.title === c.title ? b.title : `${b.title} · ${c.title}`), h('section', { class: 'card l-card' }, phase, sv, en),
    h('div', { class: 'l-ctl' }, h('button', { class: 'btn', title: T('back'), 'aria-label': T('back'), onclick: () => back() }, '⏮'), playB, next), markB,
    h('div', { class: 'row center l-time' }, time, h('label', { class: 'l-speed' }, h('span', { class: 'muted small' }, T('speed')), speed)), helpNote, hint, list,
    h('div', { class: 'row center' }, skip), c.own ? null : h('div', { class: 'l-save' }, dl)].filter(Boolean));
  Object.assign(r, { toggle, back, forward: () => forward(), mark, note, finish, advance, help });
  const seg = () => r.track.segs[r.i]; const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // the speed changes in a pause, not in the first word of a slow sentence
  function rate() { const g = seg(); const n = r.track.segs[r.i + 1]; const want = P.speed * ((g.quiet && n || g).slow ? 0.8 : 1) * (g.phase === 'help' ? P.enSpeed || 1 : 1); if (Math.abs(audio.playbackRate - want) > 0.01) audio.playbackRate = want; }
  function locate() { const t = audio.currentTime; const S = r.track.segs; let i = t < S[r.i].t ? 0 : r.i; while (i < S.length - 1 && t >= S[i].end - 0.002) i++; r.i = i; }
  const seek = (i) => { audio.currentTime = r.track.segs[i].t + 0.003; update(); };
  const firstOf = (i) => { while (i > 0 && !r.track.segs[i].first) i--; return i; };
  function back() {
    const was = stopAside(); locate(); const a = firstOf(r.i); const to = audio.currentTime - r.track.segs[a].t < LATE && a > 0 ? firstOf(a - 1) : a;
    const from = r.track.segs[to].i; if (from !== undefined) for (const i of r.helped) if (i >= from) r.helped.delete(i);        // a repeated hard line gets its English again
    seek(to); if (was) audio.play().catch(() => {});
  }
  function forward() { const was = stopAside(); locate(); let i = r.i + 1; while (i < r.track.segs.length && !r.track.segs[i].first) i++; if (i < r.track.segs.length) { seek(i); if (was) audio.play().catch(() => {}); } else advance(); }
  /** "I got lost here": the sentence playing now, or the one before when this one has only just begun. The story goes on. */
  function mark(when = audio.currentTime) {
    if (r.over || r.stage !== 'story') return;
    const S = r.track.segs; let i = S.findIndex((g) => when < g.end); if (i < 0) i = S.length - 1;
    const a = firstOf(i); let n;
    if (r.side) n = r.side.i; else if (S[i].phase === 'help') n = S[i].i;                                   // during the English: that line
    else { if (S[a].phase !== 'story') return; n = when - S[a].t < LATE && S[a].i > 0 ? S[a].i - 1 : S[a].i; }
    marks.add(n); keep(); tick(); draw(); markB.classList.add('done'); markB.textContent = '✓ ' + T('marked'); clearTimeout(r.flash); r.flash = setTimeout(() => { markB.classList.remove('done'); markB.textContent = '📍 ' + T('mark'); }, 1500);
  }
  function keep() { m.marks = [...marks]; save(); ready(); }
  function draw() {
    if (r.stage === 'after') { list.replaceChildren(); return; }
    list.replaceChildren(...[...marks].sort((a, b) => a - b).map((n) => h('li', {}, h('span', { lang: 'sv' }, ss[n].sv), h('button', { class: 'icon', title: T('unmark'), 'aria-label': T('unmark'), onclick: () => { marks.delete(n); keep(); draw(); } }, '✕'))));
  }
  /** The last track is made while the story plays: with the screen off there is no time for it at the end. */
  function ready() {
    const key = [...marks].sort((a, b) => a - b).join(); if (r.after && r.afterFor === key) return r.after;
    r.afterFor = key; tracks.after = null;
    const p = r.after = src.join(afterSteps(src, c, marks, words)).then((t) => { if (r.after === p) { tracks.after = t; link(t); } return t; });
    p.catch((e) => { console.warn('after', e); if (r.after === p) r.after = null; });
    return p;
  }
  function play(stage, from) {
    r.stage = stage; r.track = tracks[stage]; r.i = 0; r.shown = null; link(r.track); audio.src = r.track.url; const t = from ?? r.track.t0 ?? 0; if (t > 0) audio.currentTime = t; look(); update(); audio.play().catch(() => { playB.textContent = '▶'; });
  }
  /** words → story → marked places and questions → the end. skip: straight to the marked places. */
  async function advance(skip) {
    if (r.over || r.busy) return;
    if (r.stage === 'words' && skip !== true) { play('story'); return; }
    if (r.stage !== 'story' && r.stage !== 'words') { finish(); return; }
    stopAside(); r.busy = true; note(); m.at = 0; m.done++; later(); save(); if (tracks.story.own) audio.pause();
    try { if (!tracks.after) await ready(); } catch { r.busy = false; r.stage = 'after'; finish(); return; }
    r.busy = false; if (!r.over) { play('after'); draw(); }
  }
  function look() { const s = r.stage === 'story' || r.stage === 'words'; markB.hidden = skip.hidden = !s; if (dl.parentNode) dl.parentNode.hidden = !s; hint.textContent = T(s ? 'lock' : 'lockAfter'); }
  /** Marked sentences come back tomorrow, a few good ones on the next days, in Listen → Sentences. */
  function later() {
    const st = loadState(); const now = Date.now(); const plan = (n, days) => { const id = sid(c, n); if (!st.sent[id] || days === 1) st.sent[id] = { n: 0, last: now, due: now + days * DAY - DAY / 4 }; };
    [...marks].forEach((n) => plan(n, 1)); const good = goodSentences(c, words, 5, marks); good.forEach((n, k) => plan(n, 2 + k)); saveState(st); r.good = good.length;
  }
  function toggle() { if (r.side) { holdAside(); return; } audio.paused ? resume() : audio.pause(); }
  function resume() { if (r.pausedAt && Date.now() - r.pausedAt > 3000) audio.currentTime = Math.max(0, audio.currentTime - 0.8); audio.play().catch(() => {}); }   // Bluetooth needs a moment to wake up
  function update() {
    if (r.over || r.busy || r.side) return; if (r.track.own && audio.currentTime >= r.track.dur - 0.05) { advance(); return; }
    locate(); const g = seg(); const t = audio.currentTime; rate(); if (r.track.own && help.size && !audio.paused) { helpCheck(g); if (r.side) return; }
    const key = [r.stage, g.phase, g.i, g.x?.id, g.p, g.q].join();
    if (key !== r.shown) {
      r.shown = key; closePopup(); sv.classList.remove('wait'); if (r.stage === 'review' && g.phase === 'again') (r.said ??= new Set()).add(g.i); phase.textContent = T('ph_' + g.phase); phase.className = 'l-phase ' + (g.phase === 'repeat' || g.phase === 'try' ? 'repeat' : '');
      const q = c.q[g.q]; let s = null; let e = '';
      if (g.i !== undefined) { s = sentenceEl(D, ss[g.i]); if ((r.stage !== 'story' || g.phase === 'help') && g.phase !== 'slow') e = L1(ss[g.i]) || ''; sv.classList.toggle('wait', g.phase === 'try' || (r.stage === 'review' && g.phase === 'en')); }
      else if (g.x) { s = h('p', { class: 'sv', lang: 'sv' }, g.x.l); e = g.phase === 'recall' ? '' : L1(g.x); }
      else if (q) { s = h('p', { class: 'sv', lang: 'sv' }, g.phase === 'answer' ? q.a : q.q); e = g.phase === 'answer' ? q.aen : ''; }
      else if (g.p !== undefined) { s = h('p', { class: 'sv', lang: 'sv' }, c.parts[g.p].sv); e = c.parts[g.p].en; }
      sv.replaceChildren(...(s ? [s] : [])); en.textContent = e;
      if (g.phase === 'story') { m.at = g.i; if (Date.now() - (r.savedAt || 0) > 10000) { r.savedAt = Date.now(); save(); } }
      markB.disabled = g.phase !== 'story' && g.phase !== 'help';
      if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: g.phase === 'story' ? c.title : s?.textContent || T('ph_' + g.phase), artist: g.phase === 'story' ? T('lockShort') : e, album: b.title, artwork: [{ src: new URL('../../icons/icon-512.png', import.meta.url).href, sizes: '512x512', type: 'image/png' }] });
    }
    const t0 = r.track.t0 || 0; const len = r.track.dur - t0; const pos = Math.min(len, Math.max(0, t - t0)); time.textContent = `${mmss(pos)} / ${mmss(len)}`; bar.style.width = (100 * pos) / len + '%';
    if ('mediaSession' in navigator) try { navigator.mediaSession.setPositionState({ duration: len, playbackRate: audio.playbackRate, position: pos }); } catch { /* */ }
  }
  // ---------- English during the story (your own file): the story pauses after (or before) a hard line, the English is played, the story goes on
  r.helped = new Set(); r.enUrl = new Map(); r.side = null;
  const enUrl = (i) => { if (!r.enUrl.has(i)) { const k = src.en(i); r.enUrl.set(i, k && src.one ? src.one(k).then((x) => URL.createObjectURL(x)).catch(() => null) : Promise.resolve(null)); } return r.enUrl.get(i); };
  const helpAt = (i) => (P.helpAt === 'before' ? Math.max(i ? ss[i - 1].end : 0, ss[i].t - 0.25) : Math.min(ss[i].end, ss[i + 1]?.t ?? Infinity));
  function helpCheck(g) {
    const t = audio.currentTime; const now = g.i ?? -1; clearTimeout(r.helpT);
    for (let i = Math.max(0, now); i <= now + 3 && i < ss.length; i++) if (help.has(i) && !r.helped.has(i)) enUrl(i);       // ready before it is needed
    for (const i of [now, now + 1]) {
      if (i < 0 || !help.has(i) || r.helped.has(i)) continue;
      const at = helpAt(i); if (t >= at - 0.03 && t < at + 1.5) { interject(i, at); return; }
      const wait = (at - t) / audio.playbackRate; if (wait > 0 && wait < 0.7) r.helpT = setTimeout(() => { if (run === r && !r.side && !audio.paused) helpCheck(seg()); }, wait * 1000);
    }
  }
  async function interject(i, at) {
    const side = r.side = { i, at }; r.helped.add(i); audio.pause();
    phase.textContent = T('ph_help'); phase.className = 'l-phase'; sv.replaceChildren(sentenceEl(D, ss[i])); en.textContent = ss[i].en || L1(ss[i]) || ''; r.shown = null; markB.disabled = false;
    const url = await enUrl(i); if (r.side !== side) return;
    const done = () => endAside(side);
    if (url) { aside.src = url; aside.playbackRate = P.enSpeed || 1; aside.preservesPitch = true; aside.onended = aside.onerror = done; aside.play().catch(done); return; }
    const text = ss[i].en; if (!text || !('speechSynthesis' in window)) { done(); return; }          // no English voice in the files: the browser's voice
    side.speech = true; const u = new SpeechSynthesisUtterance(text); const v = speechSynthesis.getVoices().find((x) => /^en[-_]/i.test(x.lang)); u.lang = v?.lang || 'en-GB'; if (v) u.voice = v; u.rate = P.enSpeed || 1;
    u.onend = u.onerror = done; speechSynthesis.cancel(); speechSynthesis.speak(u); side.safety = setTimeout(done, 4000 + text.length * 120);
  }
  function endAside(side) {
    if (r.side !== side || r.over) return; clearTimeout(side.safety); r.side = null;
    if (Math.abs(audio.currentTime - side.at) > 0.05) audio.currentTime = side.at;
    audio.play().catch(() => {});
  }
  /** pause or play the English itself (the speech of the browser cannot wait: it is skipped) */
  function holdAside(pause = !aside.paused) {
    const side = r.side; if (!side) return;
    if (side.speech) { speechSynthesis.cancel(); endAside(side); return; }
    if (pause) { aside.pause(); playB.textContent = '▶'; } else { aside.play().catch(() => endAside(side)); playB.textContent = '⏸'; }
  }
  /** → true when the English was playing */
  function stopAside() { const side = r.side; if (!side) return false; clearTimeout(side.safety); r.side = null; aside.pause(); if (side.speech) speechSynthesis.cancel(); return true; }
  function note() {
    if (r.t0) { r.played += (Date.now() - r.t0) / 1000; r.t0 = audio.paused ? 0 : Date.now(); }
    if (r.played - (r.counted || 0) >= 1) { addTime(r.played - (r.counted || 0)); r.counted = r.played; }
    save();
  }
  function finish() {
    if (r.over) return; stopAside(); for (const u of r.enUrl.values()) u.then((x) => x && URL.revokeObjectURL(x)); note(); r.over = true; audio.pause(); clearInterval(r.timer); closePopup(); for (const t of Object.values(tracks)) if (t?.url) URL.revokeObjectURL(t.url);
    if (r.said) { const st = loadState(); r.said.forEach((i) => heard(st, sid(c, i))); saveState(st); } bar.style.width = '100%';
    const whole = r.stage === 'after'; const again = r.stage === 'review';
    app.replaceChildren(h('section', { class: 'summary' }, h('h2', {}, '🎧 ' + T(whole ? 'done' : again ? 'reviewed' : 'stopped')), h('p', {}, T('time', { m: Math.max(1, Math.round(r.played / 60)) })),
      h('p', {}, whole ? T(c.own ? 'backOwn' : 'back1', { n: marks.size, g: r.good || 0 }) : again ? T('reviewedN', { n: r.said?.size || 0 }) : T('kept')),
      h('div', { class: 'row center' }, h('a', { class: 'btn', href: './' }, T('home')), h('button', { class: 'btn primary', onclick: start }, T('toBook')))));
  }
  audio.onplay = () => { r.t0 = Date.now(); playB.textContent = '⏸'; playB.setAttribute('aria-label', T('pause')); clearInterval(r.timer); r.timer = setInterval(update, 150); };
  audio.onpause = () => { if (r.over) return; r.pausedAt = Date.now(); note(); playB.textContent = r.side ? '⏸' : '▶'; playB.setAttribute('aria-label', T('play')); clearInterval(r.timer); };
  audio.ontimeupdate = () => { if (run === r) update(); };
  audio.onended = () => advance();
  // Headphones: "next" marks during the story. One button only: pause, then play again at once, marks too. A plain pause stays a pause.
  let keyPause = 0;
  const on = { play: () => { if (keyPause && Date.now() - keyPause < QUICK) mark(); keyPause = 0; if (r.side) holdAside(false); else resume(); }, pause: () => { keyPause = Date.now(); if (r.side) holdAside(true); else audio.pause(); },
    nexttrack: () => (r.stage === 'story' && (seg().phase === 'story' || seg().phase === 'help') ? mark() : forward()), previoustrack: back, seekto: (d) => { if (stopAside()) audio.play().catch(() => {}); audio.currentTime = d.seekTime + (r.track.t0 || 0); update(); } };
  if ('mediaSession' in navigator) for (const [a, f] of Object.entries(on)) try { navigator.mediaSession.setActionHandler(a, f); } catch { /* not supported */ }
  r.media = on;
  const from = at > 0 ? tracks.story?.segs.find((g) => g.i === at)?.t : undefined;
  play(first, from); draw(); if (first !== 'review') ready();
}

document.addEventListener('keydown', (e) => {
  if (!run || run.over || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
  const f = { ' ': run.toggle, ArrowLeft: run.back, ArrowRight: run.forward, m: run.mark, M: run.mark }[e.key];
  if (f) { e.preventDefault(); f(); }
});
document.getElementById('exit').addEventListener('click', () => { if (run && !run.over) run.finish(); else location.href = './'; });
document.addEventListener('visibilitychange', () => { if (document.hidden && run && !run.over) run.note(); });
window.addEventListener('pagehide', () => { if (run && !run.over) run.note(); });
if (localStorage.getItem('sv:test')) window.bookTest = { get run() { return run; }, audio, aside };       // for tools/test_book.py

(async () => {
  [D, , site] = await Promise.all([loadData(), loadEnglish(), loadBooks()]); setManifest(D.has); await load(); start();
})().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
