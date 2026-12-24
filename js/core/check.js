// Answer checking with diagnostic feedback (word order V2/inversion/BIFF, en/ett, adjective agreement,
// definite forms, tense, typos and å/ä/ö). Pure functions; D = loaded data.
import { t } from '../i18n.js';
import { sharesSense } from './data.js';

export const norm = (s) => (s || '').toLowerCase().replace(/[’`´]/g, "'").replace(/[.,!?;:"«»()–—]/g, ' ')
  .replace(/\s+/g, ' ').trim();
export const words = (s) => norm(s).split(' ').filter(Boolean);
export const deaccent = (s) => s.replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e');
export function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m + n;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const SUBJ = new Set(['jag', 'du', 'han', 'hon', 'vi', 'ni', 'de', 'dom', 'man', 'det', 'den', 'hen']);
const SUBJUNCT = new Set(['att', 'om', 'när', 'eftersom', 'innan', 'medan', 'fast', 'fastän', 'tills', 'som', 'ifall', 'därför']);
const MIDADV = new Set(['inte', 'aldrig', 'alltid', 'ofta', 'redan', 'bara', 'också', 'nog', 'kanske', 'gärna', 'sällan', 'ibland', 'verkligen']);
const isFinite = (D, w) => (D.F.get(w) || []).some((c) => ['pres', 'past', 'imp'].includes(c.tag) && D.L.get(c.id)?.p === 'v');
const lemmaOf = (D, w) => (D.F.get(w) || []).map((c) => c.id);

/** Compare two single words. → {score: 1|0.9|0, kind} */
function wordEq(a, b) {
  if (a === b) return { s: 1, kind: 'eq' };
  if (deaccent(a) === deaccent(b)) return { s: 0.9, kind: 'diacritics' };
  const d = lev(a, b);
  if (b.length >= 4 && d === 1) return { s: 0.9, kind: 'typo' };
  if (b.length >= 8 && d === 2) return { s: 0.9, kind: 'typo' };
  return { s: 0, kind: 'diff' };
}

/** Why is `got` a wrong form of `want`? Returns a feedback string or ''. */
export function diagnoseWord(D, got, want, nextWant = '') {
  if (!got || !want) return '';
  const gl = new Set(lemmaOf(D, got)); const wc = D.F.get(want) || []; const gc = D.F.get(got) || [];
  if ((want === 'en' && got === 'ett') || (want === 'ett' && got === 'en')) {
    return `${nextWant || '…'} ${t(want === 'ett' ? 'fbGenderEtt' : 'fbGenderEn', { w: nextWant || '' })}`;
  }
  if (['sin', 'sitt', 'sina'].includes(want) && ['hans', 'hennes', 'deras'].includes(got)) return t('fbSin');
  if (['hans', 'hennes', 'deras'].includes(want) && ['sin', 'sitt', 'sina'].includes(got)) return t('fbSin');
  for (const w of wc) {
    if (!gl.has(w.id)) continue;
    const g = gc.find((c) => c.id === w.id); const tg = g ? g.tag : ''; const tw = w.tag;
    const pos = D.L.get(w.id)?.p;
    if (pos === 'n') {
      if (tw.endsWith('def') && !tg.endsWith('def')) return t('fbDef', { w: want });
      if (!tw.endsWith('def') && tg.endsWith('def')) return t('fbIndef', { w: want });
      if (tw.startsWith('pl') && !tg.startsWith('pl')) return t('fbPl', { w: want });
      if (!tw.startsWith('pl') && tg.startsWith('pl')) return t('fbSg', { w: want });
    }
    if (pos === 'v') {
      if (tw === 'sup') return t('fbSup', { w: want });
      if (tw === 'past') return t('fbPast', { w: want });
      if (tw === 'pres') return t('fbPres', { w: want });
      if (tw === 'inf') return t('fbInf', { w: want });
    }
    if (pos === 'adj') {
      if (tw === 'pos.n') return t('fbAdjT', { w: want });
      if (tw === 'pos.pl' || tw === 'sup.def') return t('fbAdjA', { w: want });
    }
    return t('fbForm', { w: want });
  }
  const e = wordEq(got, want);
  if (e.kind === 'diacritics') return t('fbDiacritics', { w: want });
  if (lev(got, want) <= 2) return t('fbSpelling', { w: want });
  return '';
}

/** Check one typed word against the target (cloze / recall). */
export function checkWord(D, ans, target, { article } = {}) {
  let a = words(ans); const tw = words(target);
  if (!a.length) return { y: 0, ok: false, notes: [] };
  const notes = [];
  if (article) {                      // recall of a noun: "en bil" / "ett hus"
    const [wa, ...rest] = a; const ga = tw[0];
    let y = 1;
    if (wa !== 'en' && wa !== 'ett') { y = 0.6; notes.push(t(ga === 'ett' ? 'fbGenderEtt' : 'fbGenderEn', { w: tw[1] })); a = [wa, ...rest]; }
    else if (wa !== ga) { y = 0.6; notes.push(`${tw[1]} ${t(ga === 'ett' ? 'fbGenderEtt' : 'fbGenderEn', { w: tw[1] })}`); a = rest; }
    else a = rest;
    const e = wordEq(a.join(' '), tw.slice(1).join(' '));
    if (e.s === 0) return { y: 0, ok: false, notes: [diagnoseWord(D, a.join(' '), tw[1])].filter(Boolean) };
    if (e.kind !== 'eq') notes.push(t(e.kind === 'typo' ? 'fbTypo' : 'fbDiacritics', { w: target }));
    return { y: Math.min(y, e.s), ok: y >= 0.9 && e.s >= 0.9, notes };
  }
  const e = wordEq(a.join(' '), tw.join(' '));
  if (e.s >= 0.9) return { y: e.s, ok: true, notes: e.kind === 'eq' ? [] : [t(e.kind === 'typo' ? 'fbTypo' : 'fbDiacritics', { w: target })] };
  const d = diagnoseWord(D, a.join(' '), tw.join(' '));
  const sameLemma = lemmaOf(D, a.join(' ')).some((id) => lemmaOf(D, tw.join(' ')).includes(id));
  return { y: sameLemma ? 0.4 : 0, ok: false, notes: d ? [d] : [], form: sameLemma };
}

/** The learner typed another Swedish word with the same meaning (arbeta for jobba)? Returns that word, or null. */
export function synonymOf(D, ans, x, lang) {
  const a = words(ans); if (a.length > 1 && (a[0] === 'en' || a[0] === 'ett' || a[0] === 'att')) a.shift();
  for (const id of lemmaOf(D, a.join(' '))) { const y = D.L.get(id); if (y && y.id !== x.id && y.l !== x.l && y.p === x.p && sharesSense(x, y, lang)) return y; }
  return null;
}

// LCS alignment with fuzzy equality
function align(A, B) {
  const m = A.length, n = B.length; const L = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--)
    L[i][j] = wordEq(A[i], B[j]).s >= 0.9 ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < m && j < n) {
    const e = wordEq(A[i], B[j]);
    if (e.s >= 0.9) { ops.push({ op: 'eq', got: A[i], want: B[j], kind: e.kind }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { ops.push({ op: 'ins', got: A[i] }); i++; }
    else { ops.push({ op: 'del', want: B[j] }); j++; }
  }
  while (i < m) ops.push({ op: 'ins', got: A[i++] });
  while (j < n) ops.push({ op: 'del', want: B[j++] });
  // pair adjacent del+ins as substitutions
  const out = [];
  for (let k = 0; k < ops.length; k++) {
    const a = ops[k], b = ops[k + 1];
    if (b && ((a.op === 'del' && b.op === 'ins') || (a.op === 'ins' && b.op === 'del'))) {
      out.push({ op: 'sub', got: a.got || b.got, want: a.want || b.want }); k++;
    } else out.push(a);
  }
  return out;
}

/** Diagnose an order-only error. A and T are word arrays with the same multiset. */
function orderNote(D, A, T, isQ) {
  const fT = T.findIndex((w) => isFinite(D, w)); const fA = A.indexOf(T[fT]);
  if (isQ && fT === 0 && fA !== 0) return t('fbQuestion');
  for (let s = 0; s < T.length; s++) {
    if (!SUBJUNCT.has(T[s])) continue;
    const ni = T.findIndex((w, k) => k > s && MIDADV.has(w));
    const vi = T.findIndex((w, k) => k > ni && isFinite(D, w));
    if (ni > s && vi > ni) {
      const aNi = A.indexOf(T[ni], A.indexOf(T[s])); const aVi = A.indexOf(T[vi], A.indexOf(T[s]));
      if (aNi > aVi && aVi >= 0) return t('fbBiff');
    }
  }
  if (fT === 1 && !SUBJ.has(T[0]) && A[0] === T[0] && fA !== 1) return t('fbInversion');
  if (fT >= 1 && fA >= 0 && fA !== fT && !(fA === 1)) return t('fbV2');
  return t('fbOrder');
}
/** Accepted alternative orders for a target sentence (subject-first variant of a fronted adverb). */
function alternatives(D, T) {
  const out = [];
  if (T.length >= 4 && !SUBJ.has(T[0]) && isFinite(D, T[1]) && SUBJ.has(T[2])) {
    const p = (D.F.get(T[0]) || []).map((c) => D.L.get(c.id)?.p);
    if (p.includes('adv')) out.push([T[2], T[1], ...T.slice(3), T[0]]);
  }
  return out;
}

/** Check a typed sentence (translation, dictation, reorder). */
export function checkSentence(D, ans, target, { isQ = /\?\s*$/.test(target), strictOrder = true } = {}) {
  const A = words(ans); const T = words(target);
  if (!A.length) return { y: 0, ok: false, notes: [], ops: T.map((w) => ({ op: 'del', want: w })) };
  for (const alt of alternatives(D, T)) if (alt.join(' ') === A.join(' ')) return { y: 1, ok: true, notes: [], ops: A.map((w) => ({ op: 'eq', got: w, want: w })) };
  const ops = align(A, T);
  const notes = [];
  const eq = ops.filter((o) => o.op === 'eq');
  const typos = eq.filter((o) => o.kind !== 'eq');
  if (eq.length === T.length && A.length === T.length) {
    for (const o of typos) notes.push(t(o.kind === 'typo' ? 'fbTypo' : 'fbDiacritics', { w: o.want }));
    return { y: typos.length ? 0.95 : 1, ok: true, notes, ops };
  }
  // same words, different order?
  const sa = [...A].sort().join(' '), st = [...T].sort().join(' ');
  if (sa === st) {
    notes.push(orderNote(D, A, T, isQ));
    return { y: strictOrder ? 0.3 : 0.6, ok: false, notes, ops, order: true };
  }
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k];
    if (o.op === 'sub') {
      const nextWant = (ops.slice(k + 1).find((x) => x.want) || {}).want || '';
      const d = diagnoseWord(D, o.got, o.want, nextWant);
      notes.push(d || `${o.got} → ${o.want}`);
    } else if (o.op === 'del') notes.push(t('fbMissing', { w: o.want }));
    else if (o.op === 'ins') notes.push(t('fbExtra', { w: o.got }));
  }
  const ratio = eq.length / Math.max(T.length, A.length);
  return { y: ratio >= 0.85 ? 0.5 : ratio >= 0.6 ? 0.25 : 0, ok: false, notes: [...new Set(notes)].slice(0, 4), ops };
}

/** Light-weight checks for free writing. */
const FRONT = new Set(['idag', 'igår', 'imorgon', 'ikväll', 'sedan', 'nu', 'då', 'ibland', 'ofta', 'därför', 'tyvärr', 'kanske_no', 'förr', 'efteråt', 'först', 'också_no', 'dessutom', 'hemma', 'här', 'där', 'på', 'i', 'efter', 'före', 'under', 'om']);
export function lint(D, text) {
  const notes = []; const sents = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim());
  if (words(text).length < 4) notes.push(t('lintShort'));
  for (const s of sents) {
    const W = words(s);
    if (W.length < 3) continue;
    // inversion: fronted adverbial followed directly by a subject pronoun, then a verb
    if (FRONT.has(W[0]) && !['på', 'i', 'efter', 'före', 'under', 'om'].includes(W[0]) && SUBJ.has(W[1]) && isFinite(D, W[2])) notes.push(t('lintInversion', { w: W[0] }));
    if (['på', 'i', 'efter', 'före', 'under'].includes(W[0])) {
      const k = W.findIndex((w, i) => i > 0 && SUBJ.has(w));
      if (k > 0 && k + 1 < W.length && isFinite(D, W[k + 1]) && !W.slice(1, k).some((w) => isFinite(D, w))) notes.push(t('lintInversion', { w: W.slice(0, k).join(' ') }));
    }
    for (let i = 0; i < W.length - 3; i++) {
      if (SUBJUNCT.has(W[i]) && SUBJ.has(W[i + 1]) && isFinite(D, W[i + 2]) && (W[i + 3] === 'inte' || W[i + 3] === 'aldrig')) notes.push(t('lintBiff', { w: W[i] }));
    }
    for (let i = 0; i < W.length - 1; i++) {
      if (W[i] !== 'en' && W[i] !== 'ett') continue;
      let k = i + 1; const adj = [];
      while (k < W.length && (D.F.get(W[k]) || []).some((c) => D.L.get(c.id)?.p === 'adj') && !(D.F.get(W[k]) || []).some((c) => D.L.get(c.id)?.p === 'n')) { adj.push(W[k]); k++; }
      const n = (D.F.get(W[k]) || []).find((c) => D.L.get(c.id)?.p === 'n' && c.tag === 'sg');
      if (!n) continue;
      const g = D.L.get(n.id).g;
      if (g && g !== W[i]) notes.push(t(g === 'ett' ? 'lintEtt' : 'lintEn', { w: W[k] }));
      for (const a of adj) {
        const c = (D.F.get(a) || []).find((x) => D.L.get(x.id)?.p === 'adj'); if (!c) continue;
        const want = D.L.get(c.id).f[g === 'ett' ? 'pos.n' : 'pos'];
        if (want && want !== a && c.tag.startsWith('pos')) notes.push(t('lintAdj', { w: `${g} ${want} ${W[k]}` }));
      }
    }
    const unk = W.filter((w) => !D.F.has(w) && !/^\d/.test(w) && w.length > 2 && !/^[A-ZÅÄÖ]/.test(w));
    const cap = s.match(/\b[A-ZÅÄÖ][a-zåäö]+/g) || [];
    const unk2 = unk.filter((w) => !cap.some((c) => c.toLowerCase() === w) || W[0] === w);
    if (unk2.length && unk2.length <= 3) notes.push(t('lintUnknown', { w: unk2.join(', ') }));
  }
  return [...new Set(notes)];
}
