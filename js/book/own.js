// Your own books: name.mp3 + name.srt (Swedish), and if you have them name.en.srt or name.ru.srt (translation). tools/my_book.py can add
// name.extra.mp3 + name.extra.srt (English voice, words, questions) and name.json (title, questions, words). A .zip with these works too.
// Everything stays in this browser (IndexedDB 'svenska-books'); nothing is uploaded.
import { parseSubs } from '../desk/srt.js';
import { clip } from '../listen/clips.js';
import { cutter, decode, quiet, length, wav, i16, RATE } from './pcm.js';
import { lay, say } from './tracks.js';

const LONG = 25 * 60, CUT = [12 * 60, 22 * 60], HARD = 6.9;
// ---------- storage
let dbp = null;
const db = () => (dbp ??= new Promise((ok, no) => { const r = indexedDB.open('svenska-books', 1); r.onupgradeneeded = () => { r.result.createObjectStore('books', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = async (stores, mode, fn) => { const t = (await db()).transaction(stores, mode); const q = fn(...stores.map((s) => t.objectStore(s))); return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const listOwn = () => tx(['books'], 'readonly', (b) => b.getAll()).catch(() => []);
export const removeOwn = (b) => tx(['books', 'files'], 'readwrite', (x, f) => { x.delete(b.id); f.delete(b.id); f.delete(b.id + '.extra'); });
const file = (id) => tx(['files'], 'readonly', (f) => f.get(id));

// ---------- opening files
/** Files of a zip → [File]. Reads the list at its end, so audio is not unpacked into memory twice. */
async function unzip(z) {
  const tail = await z.slice(Math.max(0, z.size - 66000)).arrayBuffer(); const v = new DataView(tail); let e = tail.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  const n = v.getUint16(e + 10, true); const d = new DataView(await z.slice(v.getUint32(e + 16, true), v.getUint32(e + 16, true) + v.getUint32(e + 12, true)).arrayBuffer()); const out = [];
  for (let i = 0, p = 0; i < n; i++) {
    const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true); const name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl));
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); if (name.endsWith('/')) continue;
    const h = new DataView(await z.slice(at, at + 30).arrayBuffer()); const from = at + 30 + h.getUint16(26, true) + h.getUint16(28, true); let b = z.slice(from, from + size);
    if (how === 8) b = await new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); else if (how) throw new Error('zip');
    out.push(new File([b], name.split('/').pop()));
  }
  return out;
}
const KIND = [[/\.extra\.mp3$/i, 'extra'], [/\.extra\.srt$/i, 'extraSrt'], [/\.(en|eng|english)\.(srt|vtt)$/i, 'en'], [/\.(ru|rus|russian)\.(srt|vtt)$/i, 'ru'], [/(\.(sv|swe|swedish))?\.(srt|vtt)$/i, 'sv'], [/\.json$/i, 'json'], [/\.mp3$/i, 'mp3']];
const text = async (f) => { const b = await f.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } };
/** Subtitle lines → whole sentences with their times. */
export function sentences(cues) {
  const out = []; let c = null;
  for (const q of cues) {
    if (q.start == null || !/\p{L}/u.test(q.text)) continue;
    if (c && (/[.!?…]["”»')]*$/.test(c.sv) || q.start - c.end > 1.5 || q.end - c.t > 15 || c.sv.length > 200)) { out.push(c); c = null; }
    if (c) { c.sv += ' ' + q.text; c.end = q.end; } else c = { sv: q.text, t: q.start, end: q.end };
  }
  if (c) out.push(c);
  out.forEach((s, i) => { if (out[i + 1] && s.end > out[i + 1].t) s.end = out[i + 1].t; }); return out;
}
/** Puts each translated line at the sentence it overlaps most. */
function translate(ss, cues, lang) {
  let from = 0;
  for (const q of cues) {
    while (from < ss.length - 1 && ss[from].end <= q.start) from++;
    let best = -1, most = 0; for (let i = from; i < ss.length && ss[i].t < q.end; i++) { const o = Math.min(q.end, ss[i].end) - Math.max(q.start, ss[i].t); if (o > most) { most = o; best = i; } }
    if (best >= 0) ss[best][lang] = [ss[best][lang], q.text].filter(Boolean).join(' ');
  }
}
// forms the word list does not have (old, spoken or plural forms), and endings to try when a word is not found
const ALIAS = { något: 'någon', några: 'någon', inga: 'ingen', inget: 'ingen', dessa: 'denna', detta: 'denna', sådana: 'sådan', sådant: 'sådan', sån: 'sådan', sånt: 'sådan', såna: 'sådan',
  vilka: 'vilken', vilket: 'vilken', mina: 'min', dina: 'din', sina: 'sin', våra: 'vår', era: 'er', alla: 'all', dom: 'de', mej: 'jag', dej: 'du', sej: 'sig', mera: 'mer', ej: 'inte' };
const END = ['arnas', 'ernas', 'ornas', 'arna', 'erna', 'orna', 'andes', 'ande', 'ende', 'ades', 'ade', 'ens', 'ets', 'na', 'en', 'et', 'ar', 'er', 'or', 'de', 'te', 'a', 's'];
function find(D, w) {
  const hit = D.F.get(w) || D.F.get(ALIAS[w]); if (hit) return hit;
  for (const e of END) if (w.endsWith(e) && w.length - e.length >= 3) { const r = w.slice(0, -e.length); const x = D.F.get(r) || D.F.get(r + 'a') || D.F.get(r + 'e'); if (x) return x; }
  return null;
}
/** Words of a sentence that the game knows, so they can be tapped: [from, to, word id, form, kind]. */
export function tokens(D, sv) {
  return [...sv.matchAll(/[\p{L}]+(?:[-:][\p{L}]+)*/gu)].map((m) => {
    const w = m[0].toLowerCase(); const hit = find(D, w);
    const x = hit && [...hit].sort((a, b) => D.L.get(a.id).b - D.L.get(b.id).b)[0]; return [m.index, m.index + m[0].length, x?.id || null, x?.tag || '', x ? 'w' : 'unk'];
  });
}
/** Saves the chosen files as books → {added: [title], problems: [{key, name}]} */
export async function openFiles(D, list) {
  const problems = []; const groups = new Map(); let files = [];
  for (const f of list) { if (/\.zip$/i.test(f.name)) try { files.push(...await unzip(f)); } catch (e) { console.warn(e); problems.push({ key: 'badZip', name: f.name }); } else files.push(f); }
  for (const f of files) { const k = KIND.find(([re]) => re.test(f.name)); if (!k) continue; const base = f.name.replace(k[0], ''); if (!groups.has(base)) groups.set(base, {}); groups.get(base)[k[1]] = f; }
  const added = [];
  for (const [name, g] of groups) {
    if (!g.mp3) { problems.push({ key: 'noMp3', name }); continue; }
    if (!g.sv) { problems.push({ key: 'noSrt', name }); continue; }
    const cues = parseSubs(await text(g.sv)); const j = g.json ? JSON.parse(await text(g.json)) : {};
    const ss = j.s?.length === cues.length ? cues.map((q) => ({ sv: q.text, t: q.start, end: q.end })) : sentences(cues); if (!ss.length) { problems.push({ key: 'emptySrt', name }); continue; }
    let dur; try { dur = await cutter(g.mp3).dur(); } catch { problems.push({ key: 'badMp3', name }); continue; }
    if (ss[ss.length - 1].t > dur + 2) problems.push({ key: 'longSrt', name });
    for (const l of ['en', 'ru']) if (g[l]) translate(ss, parseSubs(await text(g[l])), l);
    for (const x of j.lex || []) addWord(D, x);
    ss.forEach((s, i) => { const o = j.s?.[i]; s.tk = o?.sv === s.sv ? o.tk : tokens(D, s.sv); if (o?.sv === s.sv && o.best) s.best = 1; });
    const extra = g.extra && g.extraSrt ? Object.fromEntries(parseSubs(await text(g.extraSrt)).map((q) => [q.text, [q.start, q.end]])) : null;
    // a long file becomes several chapters, cut in the longest pause
    const cuts = [0]; for (let a = 0; ss[ss.length - 1].end - ss[a].t > LONG;) { let k = -1, most = -1; for (let i = a + 1; i < ss.length; i++) { const at = ss[i].t - ss[a].t; if (at < CUT[0]) continue; if (at > CUT[1] && k > 0) break; const gap = ss[i].t - ss[i - 1].end; if (gap >= most) { most = gap; k = i; } } if (k < 0) break; cuts.push(k); a = k; }
    const id = 'own-' + name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60);
    const ch = cuts.map((a, n) => {
      const z = cuts[n + 1] ?? ss.length; const part = ss.slice(a, z); const count = {};
      part.forEach((s, i) => s.tk.forEach((t) => { if (t[4] === 'w' && t[2]) (count[t[2]] ??= []).push(i); }));
      return { id: `${id}-${n + 1}`, own: id, from: a, title: cuts.length > 1 ? `${n + 1}` : j.title || name, title_en: j.title_en || '', title_ru: j.title_ru || '', lv: j.lv || '', s: part, q: cuts.length > 1 ? [] : j.q || [], parts: [],
        t0: n ? part[0].t - 0.3 : 0, t1: cuts[n + 1] ? ss[z].t - 0.3 : dur, w: Object.entries(count).filter(([l]) => { const x = D.L.get(l); return x && 'n v adj adv'.split(' ').includes(x.p) && x.b >= HARD; }).map(([l, at]) => [l, at.length, at[0]]) };
    });
    await tx(['books', 'files'], 'readwrite', (b, f) => { b.put({ id, own: true, title: j.title || name, title_en: j.title_en || '', title_ru: j.title_ru || '', by: '', ch, extra, lex: j.lex || [], added: Date.now() }); f.put(g.mp3.slice(), id); if (extra) f.put(g.extra.slice(), id + '.extra'); });
    added.push(j.title || name);
  }
  if (added.length) navigator.storage?.persist?.().catch(() => {});
  return { added, problems };
}
/** Words that came with a book and are not in the game's list (yet) can be tapped as well. */
export function addWord(D, x) { if (!D.L.has(x.id)) D.L.set(x.id, x); }

// ---------- sound
/** Source for tracks.js. The chapter itself is played straight from your file (story); words and review are cut out of it. */
export async function ownSource(D, b, c) {
  const mp3 = await file(c.own); if (!mp3) throw new Error('file is gone'); const main = cutter(mp3); let ex = null;
  if (b.extra) { const f = await file(c.own + '.extra'); if (f) ex = cutter(f); }
  const x = (label) => (ex && b.extra[label] ? { x: label } : null);
  const samples = async (k) => (k.x ? ex.cut(...b.extra[k.x]) : k.i !== undefined ? main.cut(Math.max(0, c.s[k.i].t - 0.12), c.s[k.i].end + 0.15) : decode((await clip(k)).slice().buffer));
  return {
    sv: (i) => ({ i }), en: (i) => x('e' + (c.from + i)), q: (n) => x('q' + n), a: (n) => x('a' + n), part: () => null,
    word: (l) => x('w ' + l) || (D.has.w.has(l) ? { f: 'w', id: l } : null), wordEn: (l) => x('W ' + l), say: (n) => x(n) || say(n),
    async join(steps, onProgress) {
      const out = []; const n = steps.filter((s) => s.k).length; let done = 0;
      for (const s of steps) { out.push(s.k ? await samples(s.k) : null); if (s.k) onProgress?.(++done / n); }        // one by one: a phone has little memory
      return lay(steps, out, length, quiet, wav);
    },
    /** The part with the English of the hard lines in it, as one track: it plays on with the screen off (a second player that
     *  starts while the screen is off is often not allowed). help: the lines with an English clip; where: 'after' | 'before'. */
    async storyWith(help, where, onProgress) {
      const ss = c.s; const ends = ss.map((s, i) => ss[i + 1]?.t ?? c.t1); const parts = []; const segs = []; let t = 0;
      const push = (x, seg) => { const d = x.length / RATE; if (!d) return; parts.push(i16(x)); segs.push({ ...seg, t, end: t + d }); t += d; };
      if (ss[0].t > c.t0 + 0.05) push(await main.cut(c.t0, ss[0].t), { phase: 'note', quiet: true });
      const block = async (a, z) => {                          // sentences a..z-1 cut at once, then split where each one starts
        if (z <= a) return; const x = await main.cut(ss[a].t, ends[z - 1]);
        for (let i = a; i < z; i++) { const p = Math.round((ss[i].t - ss[a].t) * RATE); const q = i === z - 1 ? x.length : Math.round((ss[i + 1].t - ss[a].t) * RATE); push(x.subarray(p, q), { phase: 'story', i, first: true, swedish: true }); }
      };
      const english = async (i) => {
        const y = await samples(this.en(i)); push(quiet(0.3), { phase: 'help', i, quiet: true }); push(y, { phase: 'help', i }); push(quiet(0.45), { phase: 'help', i, quiet: true });
      };
      let a = 0;
      for (let i = 0; i < ss.length; i++) {
        if (where === 'before' && help.has(i)) { await block(a, i); a = i; await english(i); }
        if (ends[i] - ss[a].t > 150) { await block(a, i + 1); a = i + 1; }                     // pieces of at most 2½ minutes
        if (where !== 'before' && help.has(i)) { await block(a, i + 1); a = i + 1; await english(i); }
        onProgress?.(i / ss.length);
      }
      await block(a, ss.length);
      return { blob: wav(parts), segs, dur: t };
    },
    /** one clip as its own small WAV (the English of a line, played between the lines of your file) */
    async one(k) { return wav([await samples(k)]); },
    story() {
      const segs = c.s.map((s, i) => ({ phase: 'story', i, first: true, t: s.t, end: c.s[i + 1]?.t ?? c.t1 }));
      if (segs[0].t > c.t0 + 0.05) segs.unshift({ phase: 'note', quiet: true, t: c.t0, end: segs[0].t });
      return { blob: mp3, segs, dur: c.t1, t0: c.t0, own: true };
    },
  };
}
