// Hidden learner model: Elo/IRT-style ability (theta) on a ln(frequency-rank) scale, per-item difficulty
// calibration, knowledge stages per lemma, mastery per grammar point and chunk, FSRS cards.
// Nothing here is ever shown as a score; the UI only shows a "level path".
import { store, today } from './storage.js';
import { review, retrievability, knownCard } from './fsrs.js';

const SLOPE = 1.7;                     // logit units per unit of ln(rank)
const sig = (x) => 1 / (1 + Math.exp(-x));
export const STAGE = { unseen: 0, seen: 1, recognised: 2, recalled: 3, produced: 4 };
// activity difficulty offsets (logits) and the knowledge stage a success proves
export const ACT = {
  intro: { d: -3, stage: 1, guess: 0 },
  meaning: { d: -1.2, stage: 2, guess: 0.25 },
  listen: { d: -0.5, stage: 2, guess: 0.33 },
  cloze: { d: -0.7, stage: 2, guess: 0.25 },
  chunk: { d: -0.4, stage: 2, guess: 0.25 },
  form: { d: -0.3, stage: 2, guess: 0.3 },
  pairs: { d: -0.6, stage: 0, guess: 0.5 },
  read: { d: -0.4, stage: 1, guess: 0.33 },
  clozeType: { d: 0.4, stage: 3, guess: 0 },
  recall: { d: 0.8, stage: 3, guess: 0 },
  reorder: { d: 0.2, stage: 4, guess: 0.05 },
  dictation: { d: 0.6, stage: 3, guess: 0 },
  shadow: { d: 0, stage: 1, guess: 0 },
  translate: { d: 1.2, stage: 4, guess: 0 },
  write: { d: 1.4, stage: 4, guess: 0 },
};

const blank = () => ({
  v: 1, theta: 7.0, n: 0, placed: false, placedAt: null,
  items: {},            // key -> {b, n, ok, st, card, last, lapse, sent}
  taps: {}, read: {}, recent: [], offset: 0,
  miss: [],              // latest mistakes: {k: item key, s: sentence id, at}
  log: {}, types: {}, lastTypes: [], sessions: 0, created: Date.now(),
});
let M = null;
export function model() { return (M ??= { ...blank(), ...store.get('model', {}) }); }
export function save() { store.set('model', model()); }
export function resetModel() { M = blank(); save(); }
export function importModel(obj) { M = { ...blank(), ...obj }; save(); }

/** Prior difficulty (b) of an item key using data D. */
export function baseB(D, key) {
  const [k, id] = [key[0], key.slice(2)];
  if (k === 'l') return D.L.get(id)?.b ?? 8;
  if (k === 'g') return ({ A1: 6.0, A2: 6.8, B1: 7.5, B2: 8.2, C1: 8.8 })[D.G.get(id)?.level] ?? 7.5;
  if (k === 'c') return ({ A1: 6.2, A2: 7.0, B1: 7.6, B2: 8.2, C1: 8.8 })[D.C.get(id)?.lvl] ?? 7.6;
  if (k === 'p') return 7.2;
  if (k === 't') return D.T.get(id)?.b ?? 7.5;
  return 7.5;
}
export function item(D, key) {
  const it = model().items[key];
  return it || { b: baseB(D, key), n: 0, ok: 0, st: 0 };
}
/** Probability the learner knows the item now (for recognition-level use). */
export function pKnown(D, key, now = Date.now()) {
  const it = model().items[key];
  if (it && it.card) return retrievability(it.card, now);
  const b = it ? it.b : baseB(D, key); const p = sig(SLOPE * (model().theta - b));
  return key[0] === 'l' && model().known?.ids[key.slice(2)] ? Math.max(p, 0.9) : p;      // in your list of known words (core/known.js)
}
/** Predicted probability of success on an activity for an item. */
export function predict(D, key, act) {
  const a = ACT[act] || ACT.meaning;
  const it = model().items[key];
  let logit;
  if (it && it.card) {
    const r = Math.min(0.995, Math.max(0.02, retrievability(it.card)));
    logit = Math.log(r / (1 - r));
    if (it.st < a.stage) logit -= 0.8 * (a.stage - it.st);   // a harder kind of task than proven so far
  } else {
    logit = SLOPE * (model().theta - (it ? it.b : baseB(D, key)));
  }
  return a.guess + (1 - a.guess) * sig(logit - a.d);
}

/** Record one answer. y in [0,1]; opts: {act, sentenceId, fast, hinted, primary, claimed ("I already know this")}
 *  primary=false: incidental evidence (other words in a sentence) — small updates, no new cards. */
export function record(D, key, y, opts = {}) {
  const m = model(); const now = Date.now();
  const act = opts.act || 'meaning'; const a = ACT[act] || ACT.meaning;
  const p = predict(D, key, act);
  const it = m.items[key] || (m.items[key] = { b: baseB(D, key), n: 0, ok: 0, st: 0 });
  const w = opts.primary === false ? 0.25 : 1;
  // ability update (bigger steps while placing)
  const kTheta = (m.placed ? Math.max(0.05, 0.5 / (1 + 0.02 * m.n)) : Math.max(0.25, 1.1 / (1 + 0.12 * m.n))) * w;
  if (key[0] !== 'p') m.theta += (kTheta * (y - p)) / SLOPE;
  m.theta = Math.max(4.5, Math.min(10, m.theta));
  // item calibration (personal difficulty)
  const kItem = (0.8 / (1 + 0.4 * it.n)) * w;
  it.b -= (kItem * (y - p)) / SLOPE;
  it.n++; if (y >= 0.5) it.ok++;
  it.last = now;
  if (opts.sentenceId && !it.sent) it.sent = opts.sentenceId;   // sentence-mining origin
  if (y >= 0.5 && a.stage > it.st) it.st = a.stage;
  if (y < 0.5 && it.st === 0) it.st = 1;
  // memory scheduling
  const cardable = key[0] === 'l' || key[0] === 'c' || (key[0] === 'g' && D.G.has(key.slice(2)));
  if (opts.primary !== false && cardable) {
    if (it.card) {
      const g = y < 0.5 ? 1 : opts.hinted || y < 0.9 ? 2 : (opts.fast && a.stage >= 3 ? 4 : 3);
      it.card = review(it.card, g, now);
      if (g === 1) it.lapse = (it.lapse || 0) + 1;
    } else if (y >= 0.9 && !opts.hinted && (p > 0.8 || opts.claimed) && a.stage >= 2) {
      it.card = knownCard(now, a.stage >= 3 ? 45 : 25);      // clearly known already
    } else if (y >= 0.5) {
      it.card = review(null, opts.hinted ? 2 : 3, now);
    } else {
      it.card = review(null, 1, now);
    }
  }
  // session success tracking → challenge controller aims at 80–85 %
  if (opts.primary !== false) {
    if (y < 0.5 && key[0] !== 'p' && key[0] !== 't' && key[0] !== 'w' && cardable) { (m.miss ??= []).push({ k: key, s: opts.sentenceId, at: now }); if (m.miss.length > 80) m.miss.shift(); }
    m.recent.push(y >= 0.5 ? 1 : 0); if (m.recent.length > 40) m.recent.shift();
    const k = m.types[act] || (m.types[act] = { n: 0, ok: 0 }); k.n++; if (y >= 0.5) k.ok++;
    if (m.recent.length >= 10) {
      const rate = m.recent.reduce((s, x) => s + x, 0) / m.recent.length;
      if (rate > 0.88) m.offset = Math.min(1.2, m.offset + 0.05);
      else if (rate < 0.76) m.offset = Math.max(-1.2, m.offset - 0.05);
    }
    m.n++;
    const d = m.log[today()] || (m.log[today()] = { sec: 0, n: 0, ok: 0, nw: 0 }); d.n++; if (y >= 0.5) d.ok++;
  }
  save();
  return { p, y };
}
/** A word was looked up (tap) while reading: evidence that it is not known yet. */
export function noteTap(D, lemmaId, sentenceId) {
  const m = model(); m.taps[lemmaId] = (m.taps[lemmaId] || 0) + 1;
  const key = 'l:' + lemmaId; const it = m.items[key] || (m.items[key] = { b: baseB(D, key), n: 0, ok: 0, st: 0 });
  it.b += 0.08; if (!it.st) it.st = 1; if (sentenceId && !it.sent) it.sent = sentenceId;
  save();
}
/** Explicit "add to my words" — sentence mining: a learning card with its original sentence. */
export function addToDeck(D, lemmaId, sentenceId) {
  const key = 'l:' + lemmaId; const m = model();
  const it = m.items[key] || (m.items[key] = { b: baseB(D, key), n: 0, ok: 0, st: 1 });
  if (sentenceId) it.sent = sentenceId;
  if (!it.card) { it.card = review(null, 1, Date.now()); it.card.due = Date.now(); }
  it.mined = true;
  save();
}
/** Words in a text that was read without tapping get mild positive evidence. */
export function noteReading(D, lemmaIds, tapped, textId) {
  const m = model();
  for (const id of lemmaIds) {
    const key = 'l:' + id; const it = m.items[key] || (m.items[key] = { b: baseB(D, key), n: 0, ok: 0, st: 0 });
    if (!tapped.has(id)) { it.b -= 0.03; if (it.st < 1) it.st = 1; }
  }
  if (textId) m.read[textId] = { at: Date.now(), taps: tapped.size };
  save();
}
export function addTime(sec) {
  const m = model(); const d = m.log[today()] || (m.log[today()] = { sec: 0, n: 0, ok: 0, nw: 0 });
  d.sec += sec; save();
}
export function noteType(act) { const m = model(); m.lastTypes.push(act); if (m.lastTypes.length > 30) m.lastTypes.shift(); }

/** Estimated number of known lemmas (from our list + extrapolation beyond it). */
export function knownCount(D) {
  let s = 0;
  for (const x of D.lex) s += Math.min(1, pKnown(D, 'l:' + x.id) * 1.02);
  // beyond the list: integrate the prior over ranks up to 20 000
  const th = model().theta; let extra = 0;
  const maxRank = Math.max(...D.lex.map((x) => x.rank));
  for (let r = maxRank; r < 20000; r += 50) extra += 50 * 0.5 * sig(SLOPE * (th - Math.log(r + 30)));
  return Math.round((s + extra) / 10) * 10;
}
export function streak() {
  const log = model().log; let n = 0; const d = new Date();
  if (!log[today(d)]) d.setDate(d.getDate() - 1);
  while (log[today(d)] && (log[today(d)].n > 0 || log[today(d)].sec > 60)) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
export function weekMinutes() {
  const log = model().log; let s = 0; const d = new Date();
  for (let i = 0; i < 7; i++) { s += log[today(d)]?.sec || 0; d.setDate(d.getDate() - 1); }
  return Math.round(s / 60);
}
export function dueCount(now = Date.now()) {
  return Object.values(model().items).filter((it) => it.card && it.card.due <= now).length;
}
export const sigmoid = sig;
