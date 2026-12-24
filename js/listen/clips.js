// Clip loader for the listening tracks. Swedish: audio/s|t|w|p/<id>.mp3. English: many clips per file in audio/en/NN.mp3,
// found through data/en.json: {packs: [{h: hash, b: bytes}], clips: {id: [pack, offset, length]}} (sentences sorted by difficulty,
// so one session needs only a few packs). The packs also hold Swedish extras (id 'sv@…': builder sentences, questions, phrases)
// and the phrases over music ('beat@…').
import { clipUrl } from '../core/audio.js';
import { framesOf, tagSize } from './mp3.js';

let EN = null;
export async function loadEnglish() {
  return (EN ??= await (await fetch(new URL('../../data/en.json', import.meta.url))).json());
}
export const hasEn = (id) => !!EN?.clips[id];
export const packUrl = (i) => new URL(`../../audio/en/${String(i).padStart(2, '0')}.mp3?v=${EN.packs[i].h}`, import.meta.url).href;
const cache = new Map();
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; })); return cache.get(key); };
async function get(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); }

/** Sound frames of a clip, key = {f: 's'|'t'|'w'|'p'|'en', id}. Rejects if it cannot be loaded. */
export function clip(key) {
  return once(key.f + '/' + key.id, async () => {
    let buf;
    if (key.f === 'en') {
      const [p, off, len] = EN.clips[key.id]; const pack = await once('pack' + p, () => get(packUrl(p)));
      const from = tagSize(new Uint8Array(pack, 0, 10)) + off; buf = pack.slice(from, from + len);      // positions count from the first sound
    }
    else buf = await get(clipUrl(key.f, key.id));
    const fr = framesOf(buf); if (!fr) throw new Error('unexpected format ' + key.id);
    return fr;
  });
}
