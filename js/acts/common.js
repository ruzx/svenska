// Shared helpers for activities.
import { h, L1 } from '../core/ui.js';
import { t } from '../i18n.js';
import { getSettings } from '../core/storage.js';
import { say } from '../core/audio.js';
import { sharesSense } from '../core/data.js';

/** word index (non-punctuation tokens) of lemma `lid` in sentence s, or -1 */
export function wordIndex(s, lid) {
  let wi = -1;
  for (const tk of s.tk) { if (tk[4] !== 'p') wi++; if (tk[2] === lid && tk[4] === 'w') return wi; }
  return -1;
}
export function wordTok(s, wi) { return s.tk.filter((tk) => tk[4] !== 'p')[wi]; }
export const surf = (s, tk) => s.sv.slice(tk[0], tk[1]);
export function head(root, typeKey, q, sub) {
  root.append(h('div', { class: 'qhead' }, h('span', { class: 'tag' }, t(typeKey)), h('h2', {}, q), sub ? h('p', { class: 'muted' }, sub) : null));
}
/** Lemmas similar to x (same POS, similar frequency) for distractors. */
export function similar(D, x, n, { tag, exclude = new Set(), sameGender = null } = {}) {
  const pool = D.lex.filter((y) => y.p === x.p && y.id !== x.id && !exclude.has(y.id) && Math.abs(y.b - x.b) < 1.2 && !sharesSense(x, y, 'en') && !sharesSense(x, y, 'ru')
    && (!tag || (y.f && y.f[tag])) && (sameGender == null || y.g === sameGender) && !y.l.includes(' '));
  const out = []; const used = new Set([x.en, x.ru]);
  const sh = pool.sort(() => Math.random() - 0.5);
  for (const y of sh) { if (used.has(y.en) || used.has(y.ru)) continue; used.add(y.en); used.add(y.ru); out.push(y); if (out.length >= n) break; }
  if (out.length < n) {   // widen
    for (const y of D.lex.filter((y) => y.p === x.p && y.id !== x.id && !used.has(y.en) && !sharesSense(x, y, 'en'))) { out.push(y); used.add(y.en); if (out.length >= n) break; }
  }
  return out;
}
export function autoplay(s, key) { if (getSettings().autoplay) say(s.sv, key); }
export const skey = (s) => (s.tid ? { f: 't', id: s.tid } : { f: 's', id: s.id });
export const capFirst = (w) => (w ? w[0].toUpperCase() + w.slice(1) : w);
export function l1(o) { return L1(o); }
