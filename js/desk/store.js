// Persistent data of the desktop page (localStorage via core/storage.js): stats, per-line levels, word bank, settings, per-video progress.
import { store } from '../core/storage.js';

export const todayKey = () => { const d = new Date(Date.now() - 4 * 36e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function hash(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return 'L' + (h >>> 0).toString(36); }

export const cfg = () => ({ phys: true, sound: true, auto: true, ...store.get('desk.cfg', {}) });
export const saveCfg = (c) => store.set('desk.cfg', { ...cfg(), ...c });

export const DAILY = 30;
const need = (L) => Math.round(120 * Math.pow(L, 1.5));
export function lvl(xp) { let L = 1, n = need(1); while (xp >= n) { xp -= n; L++; n = need(L); } return { L, cur: xp, need: n }; }
export function stats() {
  const s = { xp: 0, streak: 0, best: 0, scenes: 0, words: 0, day: '', n: 0, ...store.get('desk.stats', {}) };
  const d = todayKey(); if (s.day !== d) { s.day = d; s.n = 0; }
  return s;
}
export const saveStats = (s) => store.set('desk.stats', s);

// per-line adaptive level (-1..2) of site lines; key = hash(variant|text)
export const lineInfo = (key) => store.get('desk.lines', {})[key] || null;
export function setLine(key, lv, stars) {
  const m = store.get('desk.lines', {}); m[key] = { lv, s: stars, d: todayKey() };
  const ks = Object.keys(m); if (ks.length > 6000) ks.slice(0, ks.length - 5000).forEach((k) => delete m[k]);
  store.set('desk.lines', m);
}

// word bank
export const bank = () => store.get('desk.bank', []);
export function bankAdd(item) {
  const b = bank(); const k = item.kind + '|' + item.text.toLowerCase();
  const f = b.find((x) => x.kind + '|' + x.text.toLowerCase() === k);
  if (f) { f.n = (f.n || 1) + 1; f.d = todayKey(); if (item.why && !(f.why || '').includes(item.why)) f.why = f.why ? f.why + ', ' + item.why : item.why; if (item.ctx) f.ctx = item.ctx; }
  else { b.unshift({ ...item, n: 1, d: todayKey() }); }
  if (b.length > 800) b.length = 800; store.set('desk.bank', b);
}
export const bankRemove = (kind, text) => store.set('desk.bank', bank().filter((x) => !(x.kind === kind && x.text.toLowerCase() === text.toLowerCase())));
export const bankHas = (kind, text) => bank().some((x) => x.kind === kind && x.text.toLowerCase() === text.toLowerCase());
export const bankClear = () => store.set('desk.bank', []);
export function bankText(fmt, intro) {
  const b = bank(); const words = b.filter((x) => x.kind === 'word'), lines = b.filter((x) => x.kind === 'line'), bad = b.filter((x) => x.kind === 'bad');
  if (fmt === 'tsv') return b.map((x) => [x.kind, x.text, x.ctx || '', x.why || '', x.n, x.d, x.ref || ''].join('\t')).join('\n');
  let out = intro;
  if (words.length) out += 'WORDS\n' + words.map((x, i) => `${i + 1}. ${x.text}${x.ctx ? ` — “${x.ctx}”` : ''} (${x.why || 'saved'}${x.n > 1 ? ', ×' + x.n : ''})`).join('\n') + '\n\n';
  if (lines.length) out += 'SENTENCES\n' + lines.map((x, i) => `${i + 1}. ${x.text}`).join('\n') + '\n\n';
  if (bad.length) out += '(Lines flagged as bad subtitles — ignore)\n' + bad.map((x) => `- ${x.text}${x.ref ? ' [' + x.ref + ']' : ''}`).join('\n') + '\n';
  return out;
}

// per-video progress (key = hash of subtitle text)
export const videoKey = (h) => 'desk.v.' + h;
export const loadVideo = (h) => store.get(videoKey(h), null);
export function saveVideo(h, v) { v.updated = Date.now(); store.set(videoKey(h), v); }
// position inside a text read line by line
export const textPos = (id) => store.get('desk.tp.' + id, 0);
export const setTextPos = (id, i) => store.set('desk.tp.' + id, i);
