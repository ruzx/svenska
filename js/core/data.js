// Loads data/*.json once and builds indexes.
const base = new URL('../../data/', import.meta.url);
let P = null;
async function j(name, fallback) {
  try { const r = await fetch(new URL(name, base)); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) {
    if (fallback !== undefined) return fallback; throw e;
  }
}
export function loadData() {
  return (P ??= (async () => {
    const [lex, sentences, texts, grammar, chunks, sounds, audio] = await Promise.all([
      j('lex.json'), j('sentences.json'), j('texts.json'), j('grammar.json'), j('chunks.json'), j('sounds.json'), j('audio.json', {}),
    ]);
    const D = { lex, sentences, texts, grammar, chunks, sounds, audio };
    D.L = new Map(lex.map((x) => [x.id, x]));
    D.G = new Map(grammar.map((g) => [g.id, g]));
    D.C = new Map(chunks.map((c) => [c.id, c]));
    D.T = new Map(texts.map((t) => [t.id, t]));
    D.S = new Map(sentences.map((s) => [s.id, s]));
    // form index: lower-case form -> [{id, tag}]
    D.F = new Map();
    for (const x of lex) for (const [tag, f] of Object.entries(x.f || {})) {
      const k = f.toLowerCase(); if (!D.F.has(k)) D.F.set(k, []);
      D.F.get(k).push({ id: x.id, tag });
    }
    // sentence indexes
    D.byLemma = new Map(); D.byGrammar = new Map(); D.byChunk = new Map();
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const s of sentences) {
      s.lemmas = [...new Set(s.tk.filter((t) => t[4] === 'w').map((t) => t[2]))];
      for (const l of s.lemmas) push(D.byLemma, l, s);
      for (const g of s.g) push(D.byGrammar, g, s);
      for (const c of s.ch) push(D.byChunk, c, s);
      s.words = s.tk.filter((t) => t[4] !== 'p').length;
    }
    // audio manifest -> Set per folder
    // (old format: lists of ids; v2: {id: hash8} maps, hash used as ?v= cache-buster)
    D.has = {}; D.audioHash = {};
    for (const k of ['s', 't', 'w', 'p']) {
      const a = (audio && audio[k]) || [];
      D.has[k] = new Set(Array.isArray(a) ? a : Object.keys(a));
      D.audioHash[k] = Array.isArray(a) ? {} : a; D.has[k].hash = D.audioHash[k];   // so setManifest(D.has) is enough
    }
    return D;
  })());
}
export const gloss = (D, x, lang) => (lang === 'ru' ? x.ru : x.en) || x.en;
/** "en bil – bilen – bilar" etc. for the word popup */
export function formLine(x) {
  const f = x.f || {};
  if (x.p === 'n') return [x.g ? `${x.g} ${x.l}` : x.l, f['sg.def'], f.pl, f['pl.def']].filter(Boolean).join(' · ');
  if (x.p === 'v') return [x.l, f.pres, f.past, f.sup].filter(Boolean).join(' · ');
  if (x.p === 'adj') return [x.l, f['pos.n'], f['pos.pl'], f.comp, f.sup].filter(Boolean).join(' · ');
  return [x.l, ...Object.entries(f).filter(([t]) => t !== 'base').map(([, v]) => v)].join(' · ');
}
export const POS = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', pron: 'pronoun', det: 'determiner', conj: 'conjunction', sub: 'subjunction', num: 'number', intj: 'interjection' };
