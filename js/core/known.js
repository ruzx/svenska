// Words you already know from elsewhere (for example the "known morphs" export of the Anki add-on AnkiMorphs: a .csv with
// Morph-Lemma,Morph-Inflection), or any list with one word per line. Kept in the learner model, so Export includes it.
// A word of the game's list counts as known (pKnown at least KNOWN until it is practised); other forms make audiobook lines easier.
import { model, save } from './model.js';

export const KNOWN = 0.9;
let forms = null;                                        // Set of lower-case forms, made once from model().known.f
const words = (s) => s.toLowerCase().split(/[^\p{L}-]+/u).filter((w) => w.length > 1 && /\p{L}/u.test(w));
function cells(line) {                                   // one CSV line → cells ("a,b" quoted cells allowed)
  const out = []; let c = ''; let q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(c); c = ''; } else c += ch; }
  out.push(c); return out;
}
/** text of the file → {ids: lemmas of the game, forms: all forms} */
export function readKnown(D, text) {
  const ids = new Set(); const f = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^morph-lemma/i.test(line)) continue;
    for (const cell of cells(line).slice(0, 2)) for (const w of words(cell)) {
      f.add(w); for (const x of D.F.get(w) || []) ids.add(x.id);
    }
  }
  return { ids: [...ids], forms: [...f] };
}
/** saves the list (replaces an earlier one) → numbers to show */
export function importKnown(D, text, name) {
  const r = readKnown(D, text); const m = model();
  m.known = { at: Date.now(), name, ids: Object.fromEntries(r.ids.map((id) => [id, 1])), f: r.forms.join('\n') }; forms = null; save();
  return { lemmas: r.ids.length, forms: r.forms.length };
}
export function removeKnown() { delete model().known; forms = null; save(); }
export const knownInfo = () => { const k = model().known; return k ? { at: k.at, name: k.name, lemmas: Object.keys(k.ids).length, forms: k.f ? k.f.split('\n').length : 0 } : null; };
export const knownLemma = (id) => !!model().known?.ids[id];
export function knownForm(w) { const k = model().known; if (!k) return false; forms ??= new Set(k.f.split('\n')); return forms.has(w.toLowerCase()); }
