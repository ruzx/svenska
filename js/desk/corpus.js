// Choosing lines from the site corpus (sentences.json / texts.json) with the learner model.
import { model, pKnown } from '../core/model.js';
import { getSettings } from '../core/storage.js';
import { hash, lineInfo, todayKey, textPos } from './store.js';

const l1 = (o) => (getSettings().gloss === 'ru' ? o.ru : o.en) || o.en || '';

/** Sentences at the learner's level: mostly known words, one or two weak/due ones, difficulty near theta. */
export function pickSentences(D, { n = 20, variant = 'listen' } = {}) {
  const m = model(); const theta = m.theta; const now = Date.now(); const day = todayKey();
  const maxW = variant === 'translate' ? 10 : 14; const out = [];
  for (const s of D.sentences) {
    const w = s.words ?? s.tk.length; if (w < 4 || w > maxW) continue;
    if (variant === 'translate' && !l1(s)) continue;
    let unknown = 0, due = 0;
    for (const l of s.lemmas || []) {
      if (!D.L.has(l)) continue;
      const key = 'l:' + l; const it = m.items[key];
      if (pKnown(D, key, now) < 0.55) unknown++;
      if (it?.card && it.card.due <= now) due++;
    }
    if (unknown > 2) continue;
    const info = lineInfo(hash(variant + '|' + s.sv));
    let score = due * 1.0 + (unknown === 1 ? 0.8 : unknown === 2 ? 0.4 : 0) - Math.abs((s.b ?? theta) - theta - 0.3) * 0.7 + Math.random() * 0.9;
    if (info) score -= info.d === day ? 3 : info.s === 3 ? 1.2 : -0.3;      // not again today; lines that went badly may come back
    out.push([score, s]);
  }
  out.sort((a, b) => b[0] - a[0]);
  const top = out.slice(0, n * 3).map((x) => x[1]);
  for (let i = top.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [top[i], top[j]] = [top[j], top[i]]; }
  return top.slice(0, n).map((s) => ({ kind: 's', id: s.id, text: s.sv, trans: l1(s), tk: s.tk, audio: { f: 's', id: s.id }, sid: s.id }));
}
/** Lines of one text, continuing where the learner stopped. */
export function textLines(D, textId, n = 12) {
  const t = D.T.get(textId); if (!t) return [];
  let from = textPos(textId); if (from >= t.s.length) from = 0;
  return t.s.slice(from, from + n).map((s, k) => ({ kind: 't', textId, idx: from + k, id: `${textId}_${from + k}`, text: s.sv, trans: l1(s), tk: s.tk, audio: { f: 't', id: `${textId}_${from + k}` } }));
}
export function textChoices(D) {
  const theta = model().theta;
  return D.texts.map((t) => ({ id: t.id, title: `${t.title} (${t.lv})`, fit: Math.abs((t.b ?? theta) - theta) })).sort((a, b) => a.fit - b.fit);
}
/** lemma id of a result token, by character position in the sentence (corpus) or by the form index. */
export function lemmaFor(D, line, tok) {
  if (line?.tk && tok.pos != null) { const e = line.tk.find((x) => x[0] === tok.pos && x[4] === 'w'); if (e?.[2] && D.L.has(e[2])) return e[2]; }
  const f = D.F.get(tok.t.toLowerCase()); return f?.[0]?.id || null;
}
