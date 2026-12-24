// Item selection for phrase drills: weak lemmas, weak grammar points and a few frontier words from the hidden
// learner model; each gets a SHORT sentence in which all other words are probably known.
import { model, pKnown } from '../core/model.js';
import { retrievability } from '../core/fsrs.js';
import { store } from '../core/storage.js';

export const loadState = () => ({ hist: [], sent: {}, prefs: {}, ...store.get('drill', {}) });
export const saveState = (s) => store.set('drill', s);

const MINW = 4, MAXW = 9;
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** L1 text + speech language for a sentence under the gloss setting. */
export function l1Of(s, gloss) {
  if (gloss === 'ru' && s.ru) return { text: s.ru, lang: 'ru-RU' };
  return { text: s.en || '', lang: 'en-US' };
}

export function pickSentence(D, target, { theta, gloss, usedSent, state, relax = 0, ok = null, maxW = MAXW }) {
  const pool = target.kind === 'l' ? D.byLemma.get(target.id) : D.byGrammar.get(target.id);
  if (!pool || !pool.length) return null;
  const all = ok ? pool.filter(ok) : pool;
  const cand = all.length > 500 ? shuffle(all).slice(0, 500) : all;
  const pk = (l) => pKnown(D, 'l:' + l);
  let best = null, bestScore = 1e9;
  for (const s of cand) {
    if (usedSent.has(s.id) || s.words < MINW || s.words > maxW || (ok && !ok(s)) || !l1Of(s, gloss).text) continue;
    if (/\d/.test(s.sv)) continue;
    let unknown = 0;
    for (const l of s.lemmas) if (!(target.kind === 'l' && l === target.id) && pk(l) < 0.5) unknown++;
    if (unknown > relax) continue;
    const seen = state.sent[s.id]?.n || 0;
    const score = Math.abs((s.b ?? theta) - theta) + unknown * 0.8 + seen * 0.6 - (s.src === 'tatoeba' ? 0 : 0.3) - (D.has.s.has(s.id) ? 0.25 : 0) + Math.random() * 0.4;
    if (score < bestScore) { best = s; bestScore = score; }
  }
  return best;
}

/** Returns [{s, target:{kind,id,why}}] — up to `count` distinct phrases. ok(s): only these sentences; maxW: longest length. */
export function buildSession(D, count, gloss, { ok, maxW } = {}) {
  const m = model(); const theta = m.theta; const state = loadState(); const now = Date.now();
  const weakL = [], weakG = [];
  for (const [key, it] of Object.entries(m.items)) {
    if (key[0] === 'l' && D.L.has(key.slice(2))) {
      const due = it.card && it.card.due <= now;
      const lapse = it.lapse || 0;
      const r = it.card ? retrievability(it.card, now) : pKnown(D, key);
      if (it.n > 0 || it.card) {
        if (due || lapse > 0 || r < 0.75 || (it.n >= 2 && it.ok / it.n < 0.6)) weakL.push({ id: key.slice(2), w: (due ? 0.6 : 0) + lapse * 0.4 + (1 - r) + (it.n ? 1 - it.ok / it.n : 0) });
      }
    } else if (key[0] === 'g' && D.G.has(key.slice(2))) {
      const p = pKnown(D, key);
      if (p < 0.7 && (D.byGrammar.get(key.slice(2)) || []).length) weakG.push({ id: key.slice(2), w: 1 - p });
    }
  }
  weakL.sort((a, b) => b.w - a.w); weakG.sort((a, b) => b.w - a.w);
  // frontier words: not met yet, difficulty just above theta
  const fresh = D.lex.filter((x) => !m.items['l:' + x.id] && D.byLemma.has(x.id))
    .map((x) => ({ id: x.id, w: Math.abs(x.b - (theta + 0.3)) })).sort((a, b) => a.w - b.w).slice(0, 40);
  const wantL = Math.ceil(count * 0.55), wantG = Math.ceil(count * 0.25), wantN = Math.max(2, Math.round(count * 0.2));
  const targets = [];
  const take = (arr, n, kind, why) => { for (const x of shuffle(arr.slice(0, n * 3)).slice(0, n)) targets.push({ kind, id: x.id, why }); };
  take(weakL, wantL, 'l', 'weakW'); take(weakG, wantG, 'g', 'weakG'); take(fresh, wantN, 'l', 'fresh');
  // top up with the next-weakest / next frontier items if a pool was small
  const have = new Set(targets.map((x) => x.kind + x.id));
  for (const x of [...weakL, ...weakG.map((g) => ({ ...g, g: 1 })), ...fresh]) {
    if (targets.length >= count * 1.6) break;
    const k = x.g ? 'g' : 'l'; if (have.has(k + x.id)) continue; have.add(k + x.id);
    targets.push({ kind: k, id: x.id, why: fresh.includes(x) ? 'fresh' : k === 'g' ? 'weakG' : 'weakW' });
  }
  const used = new Set(); const out = [];
  for (const tg of shuffle(targets)) {
    if (out.length >= count) break;
    let s = pickSentence(D, tg, { theta, gloss, usedSent: used, state, ok, maxW });
    if (!s) s = pickSentence(D, tg, { theta, gloss, usedSent: used, state, relax: 1, ok, maxW });
    if (!s) continue;
    used.add(s.id); out.push({ s, target: tg });
  }
  return out;
}
