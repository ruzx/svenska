// What the audiobook page and Listen both need: book sentences as sentence objects with their clips in the packs.
import { hasEn } from '../listen/clips.js';
/** Sentences of a chapter: {id, sv, en, tk, clip}. id 'bk_nils1_5' is also the name of the English clip. */
export const chapterSentences = (c) => c.s.map((s, i) => ({ ...s, id: `bk_${c.id}_${i}`, clip: { f: 'en', id: `sv@bk_${c.id}_${i}` } }));
export const recorded = (c) => c.s.every((_, i) => hasEn(`bk_${c.id}_${i}`) && hasEn(`sv@bk_${c.id}_${i}`));
export async function loadBooks() { const r = await fetch(new URL('../../data/book.json', import.meta.url)); if (!r.ok) throw new Error('book.json ' + r.status); return r.json(); }
/** For Listen: every recorded book sentence by its id. Kept apart from D.S, so the exercises never pick one. */
export async function bookSentences() {
  try { return new Map((await loadBooks()).flatMap((b) => b.ch).filter(recorded).flatMap(chapterSentences).map((s) => [s.id, s])); } catch { return new Map(); }
}
