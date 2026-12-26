// Audio: pre-generated clips (audio/<folder>/<id>.mp3, listed in data/audio.json) with the browser's
// Swedish voice as fallback; recording for shadowing; tiny synthesized sound effects.
import { getSettings } from './storage.js';
import { framesOf, silence, toBlob } from '../listen/mp3.js';

const base = new URL('../../audio/', import.meta.url);
let ctx = null;
function ac() {
  if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() {
  ac(); if ('speechSynthesis' in window) speechSynthesis.getVoices();
  if (!voice.src) { voice.src = URL.createObjectURL(toBlob([silence(0.1)])); voice.play().catch(() => {}); }   // phones: allow later clips
}

// One player for all clips. A clip must not lose or distort its first word (a replay always sounded fine), so:
// - after a clip the player goes on with silence for a while: Bluetooth headphones and many loudspeakers fall asleep within seconds
//   when nothing plays, and wake up in the middle of the next word;
// - when they may be asleep anyway, the clip gets silence in front. The same after the microphone was used, because Bluetooth
//   then switches between its call mode and its music mode;
// - the "right answer" tones end before the voice begins.
const voice = new Audio(); voice.preload = 'auto';
const WAKE = 0.5, WAKE_MIC = 1.3;             // seconds of silence in front of a clip
const QUIET_S = 4, QUIET_N = 7;               // silence afterwards: pieces under 5 s, so that phones do not show a media player for it
let awakeUntil = -1e9, toneEnd = -1e9, micOff = -1e9, quietUrl = '';
const awake = () => { awakeUntil = performance.now() + 2000; };
/** Call when the microphone was switched off. */
export function micUsed() { micOff = performance.now(); awakeUntil = -1e9; }
export function leadTime(now = performance.now()) {
  const wake = now - micOff < 5000 ? WAKE_MIC : now > awakeUntil ? WAKE : 0.05;
  return Math.max(wake, now < toneEnd ? (toneEnd - now) / 1000 + 0.12 : 0);
}
function stayAwake(n = 0) {
  if (n >= QUIET_N || document.hidden) return;
  quietUrl ||= URL.createObjectURL(toBlob([silence(QUIET_S)]));
  voice.src = quietUrl; voice.playbackRate = 1; voice.onerror = null; voice.onended = () => { awake(); stayAwake(n + 1); };
  voice.play().then(() => { awakeUntil = performance.now() + QUIET_S * 1000 + 2000; }, () => {});
}
async function load(url) {
  for (let i = 0; ; i++) {                    // a second try, before the browser's own voice steps in
    try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return await r.arrayBuffer(); }
    catch (e) { if (i || !navigator.onLine) throw e; await new Promise((ok) => setTimeout(ok, 400)); }
  }
}

let current = null; let token = 0;
export function stop() {
  token++;
  if (current) { try { if (!current.paused) awake(); current.pause(); } catch { /* */ } current = null; }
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
      const buf = await load(clipUrl(key.f, key.id));
      if (my !== token) return;
      const frames = framesOf(buf); const lead = leadTime();
      const url = URL.createObjectURL(toBlob(frames ? [silence(lead * r), frames] : [buf]));
      const a = voice; a.src = url; a.defaultPlaybackRate = a.playbackRate = r; a.preservesPitch = true; current = a;
      try { await new Promise((res, rej) => { a.onended = res; a.onerror = rej; a.play().catch(rej); setTimeout(res, 30000); }); } finally { URL.revokeObjectURL(url); }
      if (my === token) { current = null; awake(); stayAwake(); }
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
  voice.pause();                              // no silence in the background while the microphone is on
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return null;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return null; }
  const rec = new MediaRecorder(stream); const parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  return {
    start() { parts.length = 0; rec.start(); },
    stop() {
      return new Promise((res) => {
        rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); micUsed(); res(new Blob(parts, { type: rec.mimeType })); };
        rec.stop();
      });
    },
    cancel() { try { rec.stop(); } catch { /* */ } stream.getTracks().forEach((t) => t.stop()); micUsed(); },
  };
}
export function playBlob(blob) {
  stop(); const a = new Audio(URL.createObjectURL(blob)); current = a;
  return new Promise((res) => { a.onended = () => { awake(); res(); }; a.onerror = res; a.play().catch(res); });
}

// ---------- sound effects ----------
function tone(freq, start, dur, { type = 'sine', gain = 0.1 } = {}) {
  const c = ac(); if (!c) return;
  toneEnd = Math.max(toneEnd, performance.now() + (start + dur) * 1000);
  const t = c.currentTime + start; const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
const fx = () => !muted() && getSettings().fx;
export const sfx = {
  ask() { if (fx()) { tone(587, 0, 0.12, { gain: 0.04 }); tone(880, 0.1, 0.22, { gain: 0.04 }); } },                      // your turn
  think() { if (fx()) [440, 523, 494].forEach((f, i) => tone(f, i * 0.16, 0.3, { type: 'triangle', gain: 0.04 })); },     // a guess in a puzzle story
  move() { if (fx()) tone(740, 0, 0.1, { type: 'triangle', gain: 0.04 }); },                                             // a word moves to its place
  correct() { if (!muted()) { tone(660, 0, 0.1, { gain: 0.07 }); tone(990, 0.08, 0.18, { gain: 0.07 }); } },
  soft() { if (!muted()) tone(330, 0, 0.16, { type: 'triangle', gain: 0.05 }); },
  done() { if (!muted()) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.3, { gain: 0.06 })); },
};
