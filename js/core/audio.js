// Audio: pre-generated clips (audio/<folder>/<id>.mp3, listed in data/audio.json) with the browser's
// Swedish voice as fallback; recording for shadowing; tiny synthesized sound effects.
import { getSettings } from './storage.js';

const base = new URL('../../audio/', import.meta.url);
let ctx = null;
function ac() {
  if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() { ac(); if ('speechSynthesis' in window) speechSynthesis.getVoices(); }

let current = null; let token = 0;
export function stop() {
  token++;
  if (current) { try { current.pause(); } catch { /* */ } current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
const muted = () => getSettings().muted;

let HAS = null;   // set by setManifest: {s,t,w,p: Set of ids, each with .hash = {id: hash8}}
export function setManifest(has) { HAS = has; }
/** URL of a clip; ?v=<hash> (when known) makes a regenerated clip a new cache key. */
export function clipUrl(f, id, has = HAS) {
  const hh = has?.[f]?.hash?.[id];
  return new URL(`${f}/${encodeURIComponent(id)}.mp3${hh ? '?v=' + hh : ''}`, base).href;
}

/** Speak Swedish text. key = {f: 's'|'t'|'w'|'p', id}. rate multiplies the setting. */
export async function say(text, key, { rate = 1 } = {}) {
  stop(); if (muted() || !text) return;
  const my = token; const st = getSettings();
  const r = (st.rate || 1) * rate;
  if (key && st.audio !== 'browser' && HAS && HAS[key.f] && HAS[key.f].has(key.id)) {
    try {
      // fetch (served from the offline cache by the service worker), then play from a blob URL
      const resp = await fetch(clipUrl(key.f, key.id));
      if (!resp.ok) throw new Error(resp.status);
      const url = URL.createObjectURL(await resp.blob());
      if (my !== token) return;
      const a = new Audio(url); a.playbackRate = r; a.preservesPitch = true; current = a;
      await new Promise((res, rej) => { a.onended = res; a.onerror = rej; a.play().catch(rej); setTimeout(res, 30000); });
      URL.revokeObjectURL(url);
      return;
    } catch { if (my !== token) return; /* fall back to TTS */ }
  }
  if (my !== token) return;
  return tts(text, r);
}

export function svVoices() {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => /^sv/i.test(v.lang));
}
function pickVoice() {
  const vs = svVoices(); const want = getSettings().voice;
  return vs.find((v) => v.name === want) || vs.find((v) => /Natural|Online|Google|Neural/i.test(v.name)) || vs[0] || null;
}
export function hasSwedishVoice() { return svVoices().length > 0; }
export function tts(text, rate = 1) {
  return new Promise((res) => {
    if (muted() || !('speechSynthesis' in window) || !text) return res();
    const v = pickVoice();
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'sv-SE';
    u.rate = 0.95 * rate;
    u.onend = u.onerror = () => res();
    speechSynthesis.speak(u);
    setTimeout(res, 2000 + text.length * 120);
  });
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};

// ---------- recording (shadowing) ----------
export async function recorder() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return null;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return null; }
  const rec = new MediaRecorder(stream); const parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  return {
    start() { parts.length = 0; rec.start(); },
    stop() {
      return new Promise((res) => {
        rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(parts, { type: rec.mimeType })); };
        rec.stop();
      });
    },
    cancel() { try { rec.stop(); } catch { /* */ } stream.getTracks().forEach((t) => t.stop()); },
  };
}
export function playBlob(blob) {
  stop(); const a = new Audio(URL.createObjectURL(blob)); current = a;
  return new Promise((res) => { a.onended = res; a.onerror = res; a.play().catch(res); });
}

// ---------- sound effects ----------
function tone(freq, start, dur, { type = 'sine', gain = 0.1 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + start; const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  correct() { if (!muted()) { tone(660, 0, 0.1, { gain: 0.07 }); tone(990, 0.08, 0.18, { gain: 0.07 }); } },
  soft() { if (!muted()) tone(330, 0, 0.16, { type: 'triangle', gain: 0.05 }); },
  done() { if (!muted()) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.3, { gain: 0.06 })); },
};
