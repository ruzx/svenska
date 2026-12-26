// Listening page: choose a training, build its track (programs.js), play it with lock-screen controls.
import { loadData } from '../core/data.js';
import { setManifest } from '../core/audio.js';
import { addTime } from '../core/model.js';
import { h, sentenceEl, closePopup, L1 } from '../core/ui.js';
import { getSettings, today } from '../core/storage.js';
import { applyI18n, t as t0 } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { fetchQuietly } from '../core/offline.js';
import { T } from './strings.js';
import { loadEnglish } from './clips.js';
import { build, available, mistakes, storyList, loadState, saveState, heard } from './programs.js';
import { silence, toBlob } from './mp3.js';
import { bookSentences } from '../book/shared.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); const bar = document.getElementById('bar');
const Q = new URLSearchParams(location.search);
const KINDS = [['mix', '🔀'], ['sentences', '🔁'], ['mistakes', '🩹'], ['build', '🧱'], ['shadow', '👥'], ['story', '📖'], ['beat', '🎵'], ['sounds', '👂']];
const RATED = new Set(['sentences', 'mistakes', 'shadow']);          // single sentences with their own schedule
const HIDE = new Set(['en', 'sayIt', 'which', 'tip']);                 // the Swedish is hidden while you think
const PAUSE = { short: 0.7, normal: 1, long: 1.5 };
const audio = new Audio(); audio.preload = 'auto'; audio.preservesPitch = true;
let D; let run = null; let auto = Q.has('go');          // listen.html?go=1 (the button on the phone's home screen): plays everything mixed at once

// ---------- start screen
function start() {
  run = null; bar.style.width = '0%';
  const P = { kind: 'sentences', len: 10, pause: 'normal', speed: 1, ...loadState().prefs, text: '' };
  if (KINDS.some(([k]) => k === Q.get('kind'))) P.kind = Q.get('kind');
  const nMiss = mistakes(D).length; const stories = storyList(D); const ru = getSettings().ui === 'ru';
  const radio = (name, val, ...label) => h('label', { class: 'l-opt' + (P[name] === val ? ' on' : '') },
    h('input', { type: 'radio', name, value: val, checked: P[name] === val, onchange: () => { P[name] = val; sync(); } }), h('span', {}, ...label));
  const sync = () => {
    root.querySelectorAll('.l-opt').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
    pick.hidden = P.kind !== 'story';
  };
  const pick = h('label', { class: 'field', hidden: P.kind !== 'story' }, h('span', {}, T('storyPick')),
    h('select', { onchange: (e) => { P.text = e.target.value; } }, h('option', { value: '' }, T('storyAuto')),
      stories.map(({ x, f, heard: n }) => h('option', { value: x.id }, `${x.title} (${ru ? x.title_ru : x.title_en}) · ${x.lv}${f ? ' · ' + t0(f.key) : ''}${n ? ' · ' + T('heardN', { n }) : ''}`))));
  const root = h('section', { class: 'l-start' }, h('h2', {}, '🎧 ' + T('title')), h('p', { class: 'muted' }, T('intro')),
    h('button', { class: 'btn primary huge', id: 'all', onclick: playAll }, '▶ ' + T('all'), h('small', {}, T('min', { n: allMinutes() }))),
    h('details', { class: 'l-how' }, h('summary', {}, T('homeQ')), h('p', { class: 'small' }, T('homeA'))),
    h('p', {}, h('a', { href: 'book.html' }, '📚 ' + T('book'))),
    h('div', { class: 'l-kinds' }, KINDS.filter(([k]) => available(D, k)).map(([k, ico]) => radio('kind', k, h('b', {}, `${ico} ${T(k)}`), h('small', { class: 'muted' }, T(k + 'D')),
      k === 'mistakes' ? h('small', { class: 'l-n' }, nMiss ? T('mistakesN', { n: nMiss }) : T('mistakes0')) : null))),
    pick,
    h('h3', {}, T('length')), h('div', { class: 'l-row' }, [5, 10, 20, 30].map((n) => radio('len', n, T('min', { n })))),
    h('h3', {}, T('pause')), h('div', { class: 'l-row' }, ['short', 'normal', 'long'].map((p) => radio('pause', p, T('p' + p[0].toUpperCase() + p.slice(1))))),
    h('p', { class: 'muted small' }, T('returns')),
    h('div', { class: 'row end dock' }, h('button', { class: 'btn primary', id: 'go', onclick: () => prepare(P) }, '▶ ' + T('prepare'))));
  app.replaceChildren(root); window.scrollTo(0, 0);
}

// ---------- everything mixed with one tap: the length, pauses and speed of last time
const allMinutes = () => loadState().prefs?.len || 20;
const playAll = () => prepare({ pause: 'normal', speed: 1, ...loadState().prefs, kind: 'mix', len: allMinutes(), text: '', keep: true });

/** The browser did not allow sound without a tap: one big button over the page. */
function askTap(play) {
  document.querySelector('.l-tap')?.remove();
  const b = h('button', { class: 'l-tap', onclick: () => { b.remove(); play(); } }, h('span', {}, '▶'), T('tap')); document.body.append(b); b.focus();
}
const blocked = (e) => e?.name === 'NotAllowedError';

// ---------- preparing
async function prepare(P) {
  if (!P.keep) { const st = loadState(); st.prefs = { kind: P.kind, len: P.len, pause: P.pause, speed: P.speed }; saveState(st); }
  // phones only allow sound that starts with a tap: play a moment of silence now, the real track follows when it is ready
  audio.src = URL.createObjectURL(toBlob([silence(0.3)])); const unlock = () => audio.play().catch((e) => { if (blocked(e) && !run) askTap(unlock); }); unlock();
  const fill = h('div', {}); app.replaceChildren(h('section', { class: 'card center' }, h('p', {}, T('preparing')), h('div', { class: 'pbar' }, fill)));
  let track = null;
  try { track = await build(D, P.kind, { minutes: +Q.get('min') || P.len, pause: PAUSE[P.pause], text: P.text, onProgress: (x) => { fill.style.width = Math.round(x * 100) + '%'; } }); } catch (e) { console.warn('track', e); }
  if (!track?.items.length) { document.querySelector('.l-tap')?.remove(); app.replaceChildren(h('p', { class: 'card note' }, T('failed')), h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: start }, '↺'))); return; }
  player(P, track);
}

// ---------- player
function player(P, track) {
  const { segs, items } = track; const url = URL.createObjectURL(track.blob);
  const r = run = { P, track, url, i: 0, item: -2, rated: new Map(), heard: new Set(), played: 0, tick: null, over: false };
  const phase = h('div', { class: 'l-phase' }); const en = h('p', { class: 'l-en' }); const sv = h('div', { class: 'l-sv' }); const time = h('span', { class: 'muted small' });
  const playB = h('button', { class: 'btn primary l-play', onclick: toggle }, '▶');
  const hard = h('button', { class: 'btn', onclick: () => rate('hard') }, '👎 ' + T('hard')); const easy = h('button', { class: 'btn', onclick: () => rate('easy') }, '👍 ' + T('easy'));
  const speed = h('select', { 'aria-label': T('speed'), onchange: (e) => { P.speed = +e.target.value; const st = loadState(); st.prefs.speed = P.speed; saveState(st); applyRate(); } },
    [0.75, 0.9, 1, 1.15].map((v) => h('option', { value: v, selected: v === P.speed }, `${v}×`)));
  const rated = (i) => i >= 0 && !items[i].link && RATED.has(items[i].kind);
  const rateRow = h('div', { class: 'l-rate', hidden: !items.some((x, i) => rated(i)) }, hard, easy);
  app.replaceChildren(h('section', { class: 'card l-card' }, phase, en, sv),
    h('div', { class: 'l-ctl' }, h('button', { class: 'btn', title: T('back'), 'aria-label': T('back'), onclick: back }, '⏮'), playB, h('button', { class: 'btn', title: T('forward'), 'aria-label': T('forward'), onclick: forward }, '⏭')),
    h('div', { class: 'row center l-time' }, time, h('label', { class: 'l-speed' }, h('span', { class: 'muted small' }, T('speed')), speed)),
    rateRow,
    h('p', { class: 'muted small center' }, T('lock')),
    h('div', { class: 'l-save' }, h('a', { class: 'btn', id: 'save', download: `svenska-${P.kind}-${today()}.mp3`, href: url }, '⬇ ' + T('save', { mb: (track.blob.size / 1e6).toFixed(1) })), h('small', { class: 'muted' }, T('saveNote'))),
    h('p', { class: 'muted small center l-keys' }, T('keys')));
  Object.assign(r, { toggle, back, forward, rate, note });
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // A change of speed is audible, so it happens in the pause before a slow sentence and not in its first word.
  function applyRate() { const g = segs[r.i]; const want = P.speed * ((g.quiet && segs[r.i + 1] || g).slow ? 0.8 : 1); if (Math.abs(audio.playbackRate - want) > 0.01) audio.playbackRate = want; }
  function find(t) { let i = r.i; if (t < segs[i].t) i = 0; while (i < segs.length - 1 && t >= segs[i].end - 0.002) i++; return i; }
  const seekSeg = (i) => { audio.currentTime = segs[i].t + 0.003; update(); };
  /** first segment of the sentence that is playing now / of the next one */
  function from(i) { while (i > 0 && !segs[i].first) i--; return i; }
  function back() { const a = from(r.i); seekSeg(audio.currentTime - segs[a].t < 1.5 && a > 1 ? from(a - 1) : a); }
  function forward() { let i = r.i + 1; while (i < segs.length && !segs[i].first) i++; i < segs.length ? seekSeg(i) : finish(); }
  function toggle() { audio.paused ? resume() : audio.pause(); }
  /** After a longer pause Bluetooth headphones need a moment to wake up: go back a little, so that no word is lost. */
  function resume() { if (r.pausedAt && Date.now() - r.pausedAt > 3000) audio.currentTime = Math.max(0, audio.currentTime - 0.8); audio.play().catch(() => {}); }
  function rate(v) {
    const it = segs[r.i].item; if (!rated(it)) return;
    r.rated.set(it, v); r.heard.add(it); (v === 'hard' ? hard : easy).textContent = '✓ ' + T('noted'); note();
    if (v === 'easy') forward();
  }
  function update() {
    const t = audio.currentTime; r.i = find(t); const g = segs[r.i];
    if (g.first && r.rated.get(g.item) === 'easy' && t - g.t < 1) { forward(); return; }      // marked easy: its later repeats are skipped
    applyRate();
    if (g.item !== r.item && g.item >= 0) {
      r.item = g.item; const it = items[g.item]; closePopup(); hard.disabled = easy.disabled = !rated(g.item);
      en.textContent = (it.s.en && L1(it.s)) || '';
      sv.replaceChildren(it.s.tk ? sentenceEl(D, it.s, { sid: it.s.id }) : h('p', { class: 'sv', lang: 'sv' }, it.s.sv));
      if (it.more) sv.append(h('p', { class: 'l-more', lang: 'sv' }, it.more.sv), h('p', { class: 'l-en' }, L1(it.more)));
      if (rated(g.item)) { hard.textContent = '👎 ' + T('hard'); easy.textContent = '👍 ' + T('easy'); }
      if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: it.s.sv || T(it.kind), artist: it.s.en || '', album: 'Svenska · ' + T(P.kind), artwork: [{ src: new URL('../../icons/icon-512.png', import.meta.url).href, sizes: '512x512', type: 'image/png' }] });
    }
    const hide = HIDE.has(g.phase);
    if (g.item >= 0 && !hide && !items[g.item].link) r.heard.add(g.item);
    phase.textContent = g.phase === 'tip' ? items[g.item].tip : T(g.phase === 'link' ? items[g.item].link : g.phase); en.classList.toggle('wait', g.phase === 'which' || g.phase === 'tip'); phase.className = 'l-phase ' + (g.phase === 'link' ? '' : g.phase);
    sv.classList.toggle('wait', hide);   // the Swedish appears when it is spoken
    time.textContent = `${mmss(t)} / ${mmss(track.dur)}`; bar.style.width = (100 * t) / track.dur + '%';
    if ('mediaSession' in navigator) try { navigator.mediaSession.setPositionState({ duration: track.dur, playbackRate: audio.playbackRate, position: Math.min(t, track.dur) }); } catch { /* */ }
  }
  /** Save what was heard so far (also called when the page is hidden: the phone may close it). */
  function note() {
    if (r.t0) { r.played += (Date.now() - r.t0) / 1000; r.t0 = audio.paused ? 0 : Date.now(); }
    if (r.played - (r.counted || 0) >= 1) { addTime(r.played - (r.counted || 0)); r.counted = r.played; }
    const st = loadState(); r.saved ??= new Map();
    for (const i of r.heard) {
      if (!rated(i)) { if (items[i].id) st.last[items[i].id] = Date.now(); continue; }
      const v = r.rated.get(i) || 'ok'; const id = items[i].s.id; if (r.saved.get(i) === v) continue;
      if (r.saved.has(i) && r.before.get(i)) st.sent[id] = r.before.get(i); else (r.before ??= new Map()).set(i, st.sent[id] || { n: 0 });
      heard(st, id, v === 'ok' ? null : v); r.saved.set(i, v); }
    saveState(st);
  }
  function finish() {
    if (r.over) return; r.over = true; audio.pause(); clearInterval(r.tick); note(); closePopup();
    // a story counts as heard when the session went past its last line
    const st = loadState(); const now = audio.ended ? items.length : segs[r.i].item + (segs[r.i].item === items.length - 1 ? 1 : 0);
    for (const id of new Set(items.filter((x) => x.text).map((x) => x.text.id))) if (items.findLastIndex((x) => x.text?.id === id) < now) st.texts[id] = (st.texts[id] || 0) + 1;
    saveState(st);
    const nHard = [...r.rated.values()].filter((v) => v === 'hard').length; bar.style.width = '100%';
    app.replaceChildren(h('section', { class: 'summary' }, h('h2', {}, '🎧 ' + T('done')),
      h('p', {}, T('doneN', { n: r.heard.size, m: Math.max(1, Math.round(r.played / 60)) })), nHard ? h('p', {}, T('hardN', { n: nHard })) : null,
      h('div', { class: 'row center' }, h('a', { class: 'btn', href: './' }, T('home')), h('button', { class: 'btn primary', onclick: () => { URL.revokeObjectURL(url); start(); } }, T('another')))));
  }
  r.finish = finish;
  audio.onplay = () => { r.t0 = Date.now(); playB.textContent = '⏸'; playB.setAttribute('aria-label', T('pauseBtn')); clearInterval(r.tick); r.tick = setInterval(update, 150); };
  audio.onpause = () => { if (r.over) return; r.pausedAt = Date.now(); note(); playB.textContent = '▶'; playB.setAttribute('aria-label', T('play')); clearInterval(r.tick); };
  audio.ontimeupdate = () => { if (!r.over && run === r) update(); };
  audio.onended = finish;
  if ('mediaSession' in navigator) for (const [a, f] of [['play', resume], ['pause', () => audio.pause()], ['previoustrack', back], ['nexttrack', forward],
    ['seekto', (d) => { audio.currentTime = d.seekTime; update(); }]]) try { navigator.mediaSession.setActionHandler(a, f); } catch { /* not supported */ }
  audio.src = url; r.i = 0; update();
  document.querySelector('.l-tap')?.remove();
  audio.play().catch((e) => { playB.textContent = '▶'; if (blocked(e) && run === r) askTap(() => audio.play().catch(() => {})); });
}

document.addEventListener('keydown', (e) => {
  if (!run || run.over || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
  const f = { ' ': run.toggle, ArrowLeft: run.back, ArrowRight: run.forward, 1: () => run.rate('hard'), 2: () => run.rate('easy') }[e.key];
  if (f) { e.preventDefault(); f(); }
});
document.getElementById('exit').addEventListener('click', () => { if (run && !run.over) run.finish(); else location.href = './'; });
document.addEventListener('visibilitychange', () => { if (document.hidden && run && !run.over) run.note(); });
window.addEventListener('pagehide', () => { if (run && !run.over) run.note(); });

(async () => {
  const get = (f) => fetch(new URL('../../data/' + f, import.meta.url)).then((r) => r.json());
  let builders; [D, , builders] = await Promise.all([loadData(), loadEnglish(), get('builders.json')]); D.builders = builders; D.book = await bookSentences(); setManifest(D.has);
  if (auto && available(D, 'mix')) { auto = false; playAll(); } else start();
  setTimeout(() => fetchQuietly(D, { minGapMin: 20 }), 3000);
})().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
