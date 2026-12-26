// The listening trainings. Each one turns sentences into steps; build() loads the clips and joins them into one track.
import { model, pKnown } from '../core/model.js';
import { store } from '../core/storage.js';
import { fitOf } from '../fit.js';
import { buildSession } from '../drill/select.js';
import { textSentences } from '../acts/reading.js';
import { skey } from '../acts/common.js';
import { slug } from '../core/offline.js';
import { clip, hasEn } from './clips.js';
import { silence, seconds, toBlob } from './mp3.js';

const DAY = 864e5;
const STEPS = [1, 3, 7, 14, 30];                      // days until a heard sentence is played again
const GAPS = [3, 8, 20];                              // and how many sentences later within one session
export const loadState = () => ({ sent: {}, prefs: {}, texts: {}, last: {}, ...store.get('listen', {}) });
export const saveState = (s) => store.set('listen', s);

/** A sentence was heard. rating: 'hard' = tomorrow again, 'easy' = in a month, otherwise the next step. */
export function heard(state, id, rating) {
  const it = state.sent[id] || { n: 0 };
  const n = rating === 'hard' ? 0 : rating === 'easy' ? STEPS.length : Math.min(STEPS.length, it.n + 1);
  state.sent[id] = { n, last: Date.now(), due: Date.now() + STEPS[Math.max(0, n - 1)] * DAY - DAY / 4 };
}

// ---------- which sentences
const usable = (D) => (s) => hasEn(s.id) && (s.clip ? hasEn(s.clip.id) : D.has.s.has(s.id));
const keyOf = (s) => s.clip || skey(s);              // sentences from the audiobook (js/book/shared.js) bring their own clip
function dueSentences(D, state) {
  const now = Date.now(); const ok = usable(D);
  return Object.entries(state.sent).filter(([, x]) => x.due <= now).sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => D.S.get(id) || D.book?.get(id)).filter((s) => s && ok(s));
}
/** Sentences for the learner's weak words and grammar (same choice as the phrase drills), each with its target. */
function levelSentences(D, state, count, maxW = 13) {
  const later = (s) => (state.sent[s.id]?.due || 0) > Date.now();
  return buildSession(D, count, 'en', { ok: (s) => usable(D)(s) && !later(s), maxW }).map((x) => ({ s: x.s, target: x.target }));
}
/** The latest mistakes, newest first: the sentence of the mistake, or another one with the same word or grammar. */
export function mistakes(D) {
  const m = model(); const ok = usable(D); const out = []; const seen = new Set(); const used = new Set();
  const list = [...(m.miss || [])].reverse();
  for (const [k, it] of Object.entries(m.items)) {   // answers from before mistakes were noted: a wrong last answer is due within the hour
    if (it.card && it.card.due - it.card.last < 36e5) list.push({ k, s: it.sent, at: it.card.last });
  }
  for (const x of list) {
    if (seen.has(x.k)) continue; seen.add(x.k);
    const id = x.k.slice(2);
    const pool = [D.S.get(x.s), ...((x.k[0] === 'l' ? D.byLemma : x.k[0] === 'c' ? D.byChunk : D.byGrammar).get(id) || [])];
    const cov = (s) => s.lemmas.filter((l) => l !== id && pKnown(D, 'l:' + l) < 0.5).length + Math.abs(s.b - m.theta) * 0.3;
    let s = pool[0] && ok(pool[0]) && !used.has(pool[0].id) ? pool[0] : null;
    if (!s) for (const c of pool.slice(1, 400)) if (ok(c) && !used.has(c.id) && (!s || cov(c) < cov(s))) s = c;
    if (!s) continue;
    used.add(s.id); out.push({ s, target: { kind: x.k[0], id }, at: x.at });
  }
  return out.sort((a, b) => b.at - a.at);
}
export function storyList(D) {
  const m = model(); const state = loadState(); const known = (l) => pKnown(D, 'l:' + l) >= 0.5;
  return D.texts.filter((x) => x.s.every((_, i) => hasEn(`${x.id}_${i}`) && D.has.t.has(`${x.id}_${i}`)))
    .map((x) => ({ x, f: m.placed ? fitOf(x, known) : null, heard: state.texts[x.id] || 0 }))
    .sort((a, b) => a.heard - b.heard || Math.abs((a.f?.c ?? 1) - 0.95) - Math.abs((b.f?.c ?? 1) - 0.95));
}

// ---------- steps: {k: clip key} plays a clip, {gap: s} is a pause, {echo: x} a pause of x times the last Swedish clip
const sv = (s, phase, extra) => ({ k: keyOf(s), phase, ...extra });
const en = (s) => ({ k: { f: 'en', id: s.id }, phase: 'en' });
const FIRST = {
  sentences: (s) => [en(s), { gap: 0.5 }, sv(s, 'listen'), { echo: 1, phase: 'repeat' }, sv(s, 'listen'), { echo: 1, phase: 'repeat' }],
  mistakes: (s, D, tg) => [en(s), { gap: 0.5 }, sv(s, 'listen'), { gap: 0.6 },
    ...(tg?.kind === 'l' && D.has.w.has(tg.id) ? [{ k: { f: 'w', id: tg.id }, phase: 'listen' }, { gap: 1.4, phase: 'repeat' }] : []),
    sv(s, 'listen'), { echo: 1.1, phase: 'repeat' }, sv(s, 'listen'), { echo: 1, phase: 'repeat' }],
  shadow: (s) => [en(s), { gap: 0.5 }, sv(s, 'listen', { slow: true }), { gap: 0.5 }, sv(s, 'listen'), { echo: 1.15, phase: 'repeat' },
    sv(s, 'along', { slow: true }), { gap: 0.9 }, sv(s, 'along'), { gap: 0.9 }, sv(s, 'along'), { gap: 1.2 }],
};
const recall = (s) => [en(s), { echo: 1.4, plus: 0.8, phase: 'sayIt' }, sv(s, 'listen'), { echo: 0.8, plus: 0.3, phase: 'repeat' }];
const AGAIN = { sentences: recall, mistakes: recall, shadow: (s) => [sv(s, 'along'), { gap: 0.9 }, sv(s, 'along'), { gap: 1.2 }] };

// ---------- trainings that do not use the sentence list: each returns blocks {id, items: [{s: {sv, en}}], steps: [{…, at: item index}]}
const extra = (id, phase) => ({ k: { f: 'en', id: 'sv@' + id }, phase });
const said = (id) => ({ k: { f: 'en', id }, phase: 'en' });
const byNeed = (list, state, weight) => list.map((x) => ({ x, w: weight(x) + (Date.now() - (state.last[x.id] || 0) < 2 * DAY ? 2 : 0) })).sort((a, b) => a.w - b.w).map((o) => o.x);

/** Sentence builder: a ladder of growing sentences per grammar point, weakest points first. */
function builderBlocks(D, state) {
  const list = D.builders.map((b) => ({ ...b, id: 'b:' + b.g })).filter((b) => hasEn(`b_${b.g}_tip`) && b.s.every((_, i) => hasEn(`b_${b.g}_${i}`) && hasEn(`sv@b_${b.g}_${i}`)));
  return byNeed(list, state, (b) => pKnown(D, 'g:' + b.g) + Math.random() * 0.1).map((b) => {
    const items = b.s.map(([e, s]) => ({ s: { sv: s[0].toUpperCase() + s.slice(1), en: e }, tip: b.tip }));
    const steps = [{ ...said(`b_${b.g}_tip`), phase: 'tip', at: 0 }, { gap: 1 }];
    b.s.forEach((_, i) => steps.push({ ...said(`b_${b.g}_${i}`), at: i }, { wait: `sv@b_${b.g}_${i}`, phase: 'sayIt' }, extra(`b_${b.g}_${i}`, 'listen'), { echo: 1, phase: 'repeat' }, extra(`b_${b.g}_${i}`, 'listen'), { echo: 0.9, phase: 'repeat' }));
    for (const i of [1, 3, 5, 4, 2, 5]) steps.push({ ...said(`b_${b.g}_${i}`), at: i }, { wait: `sv@b_${b.g}_${i}`, phase: 'sayIt' }, extra(`b_${b.g}_${i}`, 'listen'), { gap: 1.2 });
    return { id: b.id, items, steps };
  });
}
/** Sound training: two similar words, then "which one was it?". */
function soundBlocks(D, state) {
  const list = D.sounds.pairs.filter((p) => hasEn(`p_${p.id}_0`) && hasEn(`p_${p.id}_1`) && D.has.p.has(slug(p.a)) && D.has.p.has(slug(p.b))).map((p) => ({ p, id: 'p:' + p.id }));
  return byNeed(list, state, () => Math.random()).map(({ p, id }) => {
    const w = [p.a, p.b]; const snd = (k, phase) => ({ k: { f: 'p', id: slug(w[k]) }, phase });
    const items = [0, 1].map((k) => ({ s: { sv: `${w[k]}`, en: p.en[k], ru: p.ru[k] } }));
    const steps = [];
    for (const k of [0, 1]) steps.push({ ...snd(k, 'listen'), at: k }, { gap: 0.5 }, { ...said(`p_${p.id}_${k}`), phase: 'listen' }, { gap: 0.4 }, snd(k, 'listen'), { gap: 1.1, phase: 'repeat' });
    steps.push(snd(0, 'listen'), { gap: 0.35 }, { ...snd(1, 'listen'), at: 1 }, { gap: 0.35 }, { ...snd(0, 'listen'), at: 0 }, { gap: 0.35 }, { ...snd(1, 'listen'), at: 1 }, { gap: 1.2 });
    const quiz = [0, 1, Math.random() < 0.5 ? 0 : 1, Math.random() < 0.5 ? 0 : 1].sort(() => Math.random() - 0.5);
    for (const k of quiz) steps.push({ ...snd(k, 'which'), at: k }, { gap: 2.4, phase: 'which' }, { ...said(`p_${p.id}_${k}`), phase: 'listen' }, { gap: 0.4 }, snd(k, 'listen'), { gap: 1 });
    return { id, items, steps };
  });
}
/** Phrases over music: ready-made 36-second pieces; four phrases, then the same four again. */
function beatBlocks(D, state) {
  const list = D.chunks.filter((c) => hasEn('beat@' + c.id)).map((c) => ({ c, id: 'c:' + c.id }));
  const all = byNeed(list, state, ({ c }) => pKnown(D, 'c:' + c.id) + Math.abs(c.b - model().theta) * 0.2 + Math.random() * 0.1)
    .map(({ c, id }) => ({ id, items: [{ s: { sv: `${c.c}`, en: c.en, ru: c.ru }, more: { sv: c.ex, en: c.exen, ru: c.exru } }], steps: [{ k: { f: 'en', id: 'beat@' + c.id }, phase: 'music', at: 0 }] }));
  const out = []; for (let i = 0; i < all.length; i += 4) { const four = all.slice(i, i + 4); out.push(...four, ...four); }
  return out;
}
const BLOCKS = { build: builderBlocks, sounds: soundBlocks, beat: beatBlocks };
/** Which trainings have their recordings? */
export const available = (D, kind) => (BLOCKS[kind] ? BLOCKS[kind](D, loadState()).length > 0 : kind !== 'mix' || hasEn('mix_sentences'));

/** Sentences of a session, most useful first. own: only real mistakes, nothing added when there are few. */
export function candidates(D, kind, minutes, own = false) {
  const state = loadState(); const n = Math.ceil(minutes * (kind === 'shadow' ? 4 : 1.8)) + 4;
  if (kind === 'mistakes') {
    const list = mistakes(D).slice(0, n); const ids = new Set(list.map((x) => x.s.id));
    return own || list.length >= n ? list : [...list, ...levelSentences(D, state, n - list.length).filter((x) => !ids.has(x.s.id))];
  }
  if (kind === 'shadow') return levelSentences(D, state, n, 10);
  const due = dueSentences(D, state).slice(0, Math.round(n / 2)).map((s) => ({ s, target: null, review: true })); const ids = new Set(due.map((x) => x.s.id));
  const fresh = levelSentences(D, state, n).filter((x) => !ids.has(x.s.id));
  const out = [];                                   // mixed: one that returns, one new
  while (due.length || fresh.length) { if (fresh.length) out.push(fresh.shift()); if (due.length) out.push(due.shift()); }
  return out;
}

/** "Everything mixed": [training, share of the time, spoken link]. The phrases with music fill the rest and end the session. */
function mixPlan(D, minutes) {
  const long = minutes >= 10; const story = long && shortStory(D, minutes * 60 * 0.4);
  const list = [['sentences', long ? 0.18 : 0.26, 'mix_sentences'], ['mistakes', long ? 0.09 : 0.17, 'mix_mistakes'],
    ...(long ? [['build', minutes >= 20 ? 0.15 : 0.1, 'mix_build']] : []), ['sounds', minutes >= 20 ? 0.08 : 0.03, 'say_pairs'],
    ...(story ? [['story', 0, 'mix_story', story]] : []), ['shadow', long ? 0.08 : 0.14, 'mix_shadow'], ['beat', 1, 'mix_beat']];
  return list.filter(([k]) => available(D, k) && (k !== 'mistakes' || mistakes(D).length));
}
/** The best-fitting story that takes at most `max` seconds when played three times (the length is a guess from the text). */
function shortStory(D, max) {
  const guess = (x) => x.s.reduce((a, s) => a + s.sv.length * 0.068 * 4.3 + s.en.length * 0.055 + 3, 0) + 25;
  const list = storyList(D).map((o) => ({ ...o, len: guess(o.x) })); const least = Math.min(...list.map((o) => o.heard));
  return (list.find((o) => o.heard === least && o.len <= max) || list.find((o) => o.len <= max))?.x.id;
}

/** Loads clips and joins them. Returns {blob, segs: [{t, end, item, phase, slow, first, quiet}], items: [{s, kind, …}], dur}. */
export async function build(D, kind, { minutes, pause = 1, text, onProgress }) {
  const parts = []; const segs = []; const items = []; let t = 0; let lastSv = 2; const total = minutes * 60; const played = new Set();
  const put = (frames, seg) => { parts.push(frames); const d = seconds(frames); segs.push({ t, end: t + d, ...seg }); t += d; };
  const rest = (s, seg) => put(silence(s), { quiet: true, ...seg });
  const progress = () => onProgress?.(Math.min(1, t / total));
  const run = async (steps, item, first, base = 0) => {
    for (const st of steps) {
      if (st.at !== undefined) { item = base + st.at; first = true; }
      if (st.wait) { rest((seconds(await clip({ f: 'en', id: st.wait })) * 1.4 + 1.2) * pause, { item, phase: st.phase, first }); continue; }
      if (st.k) { const f = await clip(st.k); if (st.k.f !== 'en' || st.k.id.startsWith('sv@')) lastSv = seconds(f); put(f, { item, phase: st.phase, slow: st.slow, first }); }
      else rest((st.gap ?? st.echo * lastSv + (st.plus || 0.3)) * (st.phase ? pause : 1), { item, phase: st.phase || segs[segs.length - 1]?.phase, first });
      first = false;
    }
  };
  // One training from now until about `limit` (seconds of the whole track).
  async function blocks(kind, limit) {
    const start = t; let n = 0;
    for (const b of BLOCKS[kind](D, loadState())) {
      if (n && t > start + (limit - start) * 0.92) break;
      try { await Promise.all(b.steps.filter((x) => x.k).map((x) => clip(x.k))); } catch (e) { console.warn('skipped', b.id, e); continue; }
      const base = items.length; items.push(...b.items.map((x) => ({ ...x, id: b.id, kind }))); n++;
      await run(b.steps, base, true, base); rest(kind === 'beat' ? 0.024 : 1.2, { item: items.length - 1, phase: segs[segs.length - 1].phase });
      progress();
    }
  }
  async function stories(limit, only) {
    const start = t; const list = only ? [D.T.get(only)] : storyList(D).map((o) => o.x);
    for (const [k, x] of list.entries()) {
      if (k && t > start + (limit - start) * 0.75) break;
      const ss = textSentences(x); const at = items.length; items.push(...ss.map((s) => ({ s, text: x, kind: 'story' })));
      try { await Promise.all(ss.flatMap((s) => [clip(skey(s)), clip({ f: 'en', id: s.id })])); } catch (e) { console.warn('story skipped', x.id, e); items.length = at; continue; }
      for (const [i, s] of ss.entries()) await run([sv(s, 'whole'), { gap: 0.45 }], at + i, true);
      rest(1.2, { item: at, phase: 'whole' });
      for (const [i, s] of ss.entries()) await run([sv(s, 'listen'), { gap: 0.5 }, en(s), { gap: 0.5 }, sv(s, 'listen'), { echo: 1, phase: 'repeat' }], at + i, true);
      rest(1, { item: at, phase: 'whole' });
      for (const [i, s] of ss.entries()) await run([sv(s, 'whole'), { gap: 0.45 }], at + i, true);
      rest(1.5, { item: at + ss.length - 1, phase: 'whole' });
      const qs = x.q.map((q, i) => ({ q, id: `${x.id}_${i}` })).filter((o) => hasEn('sv@q_' + o.id) && hasEn('sv@a_' + o.id));
      if (qs.length && hasEn('say_q')) try {
        const base = items.length; const steps = [{ ...said('say_q'), at: 0 }, { gap: 0.8 }];
        qs.forEach((o, i) => steps.push({ ...extra('q_' + o.id, 'question'), at: 2 * i }, { gap: 3.5, phase: 'question' }, { ...extra('a_' + o.id, 'answer'), at: 2 * i + 1 }, { echo: 1, phase: 'repeat' }));
        await Promise.all(steps.filter((s) => s.k).map((s) => clip(s.k)));
        items.push(...qs.flatMap((o) => [{ s: { sv: o.q.q }, text: x, kind: 'story' }, { s: { sv: o.q.a[0].toUpperCase() + o.q.a.slice(1), en: o.q.q }, text: x, kind: 'story' }]));
        await run(steps, base, true, base);
      } catch (e) { console.warn('questions skipped', x.id, e); }
      rest(1.5, { item: items.length - 1, phase: 'whole' });
      progress();
    }
  }
  async function sentences(kind, limit, own) {
    const start = t; const cand = candidates(D, kind, (limit - start) / 60, own).filter((c) => !played.has(c.s.id));
    const load = (c) => Promise.all([clip(keyOf(c.s)), clip({ f: 'en', id: c.s.id })]).then(() => true, () => false);
    cand.forEach((c, i) => { c.ready = i < 12 ? load(c) : null; });
    const queue = [...cand]; let next = 12;
    while (queue.length && t < limit) {
      if (next < cand.length) { cand[next].ready ??= load(cand[next]); next++; }
      let e = queue.shift();
      if (!e.n && t > start + (limit - start) * 0.8) { const k = queue.findIndex((q) => q.n); if (k < 0) { if (items.length) break; } else e = queue.splice(k, 1)[0]; }   // no new sentences near the end
      if (!e.n) { if (!(await (e.ready ??= load(e)))) continue; e.n = 0; e.item = items.length; items.push({ s: e.s, target: e.target, review: e.review, kind }); played.add(e.s.id); }
      await run(e.n || e.review ? AGAIN[kind](e.s, D, e.target) : FIRST[kind](e.s, D, e.target), e.item, true);
      if (e.n < GAPS.length - (kind === 'shadow' ? 2 : 0)) queue.splice(Math.min(GAPS[e.n] - 1, queue.length), 0, e);
      e.n++; progress();
    }
  }
  const part = (k, limit, opt) => (BLOCKS[k] ? blocks(k, limit) : k === 'story' ? stories(limit, opt) : sentences(k, limit, opt));

  rest(0.8, { item: -1, phase: 'listen' });
  if (kind === 'mix') {
    for (const [k, share, link, opt] of mixPlan(D, minutes)) {
      const mark = [parts.length, segs.length, items.length, t];
      if (hasEn(link)) try { items.push({ kind: k, s: { sv: '' }, link: k }); await run([{ ...said(link), phase: 'link', at: 0 }, { gap: 0.8 }], 0, true, items.length - 1); } catch (e) { console.warn('link', e); items.length = mark[2]; }
      const n = items.length;
      await part(k, share === 1 ? Math.max(total, t + 30) : t + share * total, k === 'mistakes' ? true : opt);
      if (items.length === n) { [parts.length, segs.length, items.length, t] = mark; }        // nothing to play: without its announcement
      else rest(0.8, { item: items.length - 1, phase: segs[segs.length - 1].phase });
    }
  } else await part(kind, total, kind === 'story' ? text : undefined);
  rest(0.6, { item: Math.max(0, items.length - 1), phase: 'listen' });
  return { blob: toBlob(parts), segs, items, dur: t };
}
