// What is played around a chapter, as steps. A source (`src`) knows where the sound comes from: SITE = the packs of the site,
// own.js = your own MP3. src.sv(i) … return a reference or null when there is no such recording; src.join(steps) makes one track.
import { model, pKnown } from '../core/model.js';
import { knownForm } from '../core/known.js';
import { clip, hasEn } from '../listen/clips.js';
import { silence, seconds, toBlob } from '../listen/mp3.js';

export const WORDS = 7, MAX_MARKS = 20;
const ref = (id) => (hasEn(id) ? { f: 'en', id } : null);
export const say = (name) => ref('bk_' + name);                       // short announcements, the same for every book
export const siteSource = (c) => ({
  sv: (i) => ref(`sv@bk_${c.id}_${i}`), en: (i) => ref(`bk_${c.id}_${i}`), part: (p) => ref(`bk_${c.id}_p${p}`), q: (q) => ref(`sv@bk_q${c.id}_${q}`), a: (q) => ref(`sv@bk_a${c.id}_${q}`),
  word: (l) => ref('sv@bk_w_' + l), wordEn: (l) => ref('bk_w_' + l), say,
  async join(steps, onProgress) {
    let done = 0; const n = steps.filter((s) => s.k).length;
    const clips = await Promise.all(steps.map((s) => (s.k ? clip(s.k).then((f) => { onProgress?.(++done / n); return f; }) : null)));
    return lay(steps, clips, seconds, silence, toBlob);
  },
});
/** Puts clips and pauses in a row → {blob, segs: [{t, end, first, quiet, …step}], dur}. {gap: s} is a pause, {echo: x} one as long as the last Swedish clip times x. */
export function lay(steps, clips, length, quiet, pack) {
  const parts = []; const segs = []; let t = 0; let last = 1; let seg = {};
  steps.forEach((s, n) => {
    const { k, gap, echo, swedish, ...own } = s; if (k) seg = own;
    const f = clips[n] || quiet(gap ?? echo * last + 0.3); const d = length(f); if (k && swedish) last = d;
    parts.push(f); segs.push({ ...seg, ...own, first: !!(k && s.first), quiet: !k, t, end: t + d }); t += d;
  });
  return { blob: pack(parts), segs, dur: t };
}
/** a clip, or time to read the screen when it was never recorded */
const play = (k, step, wait = 0) => (k ? [{ k, ...step }] : wait ? [{ gap: wait, ...step }] : []);

/** The words worth a minute before the chapter: probably unknown, and the more often they come the better. In the order of the story. */
export function wordsFor(D, c, src) {
  const th = model().theta;
  return c.w.filter(([l]) => D.L.has(l) && src.word(l) && pKnown(D, 'l:' + l) < 0.6)
    .map(([l, n, at]) => ({ x: D.L.get(l), at, w: Math.min(n, 6) - Math.max(0, D.L.get(l).b - th) * 0.4 }))
    .sort((a, b) => b.w - a.w).slice(0, WORDS).sort((a, b) => a.at - b.at).map((o) => o.x);
}
export function wordSteps(src, words) {
  if (!words.length) return [];
  const sv = (x, phase, first) => play(src.word(x.id), { phase, x, first, swedish: true }); const en = (x) => play(src.wordEn(x.id), { phase: 'word', x }, 1.6);
  return [...play(src.say('say_words'), { phase: 'note' }), { gap: 0.8 },
    ...words.flatMap((x) => [...sv(x, 'word', true), { gap: 0.5 }, ...en(x), { gap: 0.5 }, ...sv(x, 'word'), { gap: 1.1 }]),
    ...play(src.say('say_again'), { phase: 'note' }), { gap: 0.8 },
    ...words.flatMap((x) => [...sv(x, 'recall', true), { gap: 2.2 }, ...en(x), { gap: 0.8 }]),
    ...play(src.say('say_story'), { phase: 'note' }), { gap: 1.2 }];
}
/** Words of a line that are probably new to you: known to the game but pKnown < 0.5, or not in the game at all (names left out). */
export function newWords(D, s) {
  return s.tk.filter((t) => {
    if (t[4] === 'w' && t[2]) return D.L.has(t[2]) && pKnown(D, 'l:' + t[2]) < 0.5;
    const w = s.sv.slice(t[0], t[1]); return w.length > 2 && w === w.toLowerCase() && !knownForm(w);     // capitals: a name, or not sure
  }).length;
}
/** "English during the story": the lines with at least `min` new words that have an English voice or text. → Set of i */
export function helpLines(D, c, src, min) {
  if (!min) return new Set();
  return new Set(c.s.map((s, i) => i).filter((i) => (src.en(i) || (c.own && c.s[i].en)) && newWords(D, c.s[i]) >= min));
}
/** The chapter from single clips (books of the site). i = number of the sentence. help: lines with English before or after them. */
export function storySteps(src, c, summaries, help = new Set(), where = 'after') {
  const at = new Map(c.parts.map((p, n) => [p.at, n]));
  return c.s.flatMap((_, i) => {
    const p = at.get(i); const st = [];
    if (p !== undefined) { if (i) st.push({ gap: 1.1 }); if (summaries && src.part(p)) st.push({ k: src.part(p), phase: 'part', p, first: true }, { gap: 0.9 }); }
    const en = help.has(i) && src.en(i) ? [{ k: src.en(i), phase: 'help', i }, { gap: 0.5 }] : [];
    const line = [{ k: src.sv(i), phase: 'story', i, first: true, swedish: true }, { gap: 0.4 }];
    return [...st, ...(where === 'before' ? [...en, ...line] : [...line, ...en])];
  }).concat({ gap: 1 });
}
/** Some sentences slowly, in English, at normal speed. */
const explain = (src, list) => list.flatMap((i) => [{ k: src.sv(i), phase: 'slow', slow: true, i, first: true, swedish: true }, { gap: 0.6 }, ...play(src.en(i), { phase: 'en', i }, 3), { gap: 0.6 },
  { k: src.sv(i), phase: 'again', i, swedish: true }, { echo: 0.8, phase: 'repeat' }, { gap: 0.5 }]);
/** After the chapter: the marked places, then the questions. */
export function afterSteps(src, c, marks, words) {
  let list = [...marks].sort((a, b) => a - b).slice(0, MAX_MARKS); const none = !list.length; if (none) list = goodSentences(c, words, 3);
  const q = c.q.flatMap((_, n) => (src.q(n) && src.a(n) ? [{ k: src.q(n), phase: 'question', q: n, first: true }, { gap: 4 }, { k: src.a(n), phase: 'answer', q: n, swedish: true }, { echo: 0.8 }, { gap: 0.6 }] : []));
  return [{ gap: 0.8, phase: 'note' }, ...play(src.say(none ? 'say_none' : 'say_marks'), { phase: 'note' }), { gap: 0.8 }, ...explain(src, list), ...(q.length ? [...play(src.say('say_q'), { phase: 'note' }), { gap: 0.8 }, ...q] : [])];
}
/** On later days: say it yourself after the English, then hear it. */
export const reviewSteps = (src, list) => list.flatMap((i) => [...play(src.en(i), { phase: 'en', i, first: true }, 3), { gap: 4, phase: 'try' }, { k: src.sv(i), phase: 'again', i, swedish: true }, { echo: 1, phase: 'repeat' }, { k: src.sv(i), phase: 'again', i, swedish: true }, { gap: 1.2 }]);
/** The best sentences for later days: those chosen in the text file (best), first the ones with a word taught before the chapter. */
export function goodSentences(c, words, n, not = new Set()) {
  const taught = new Set(words.map((x) => x.id)); const some = c.s.some((s) => s.best); const len = (s) => s.sv.split(' ').length;
  return c.s.map((s, i) => ({ s, i, hit: s.tk.some((t) => taught.has(t[2])) })).filter((o) => (some ? o.s.best : len(o.s) >= 4 && len(o.s) <= 12) && !not.has(o.i))
    .sort((a, b) => b.hit - a.hit || a.s.sv.length - b.s.sv.length).slice(0, n).map((o) => o.i).sort((a, b) => a - b);
}
