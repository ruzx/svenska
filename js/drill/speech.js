// Speech helpers for the drill: L1 prompts via speechSynthesis, Swedish recognition via Web Speech API.
// Everything has timeouts: a missing voice or recognizer must never hang a session.
import { getSettings } from '../core/storage.js';
import { micUsed } from '../core/audio.js';

export const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

/** Speak the learner's own language (en-US / ru-RU). Always resolves, at the latest after a length-based timeout. */
export function speakL1(text, lang = 'en-US') {
  return new Promise((res) => {
    const st = getSettings();
    if (st.muted || !text || !('speechSynthesis' in window)) return res();
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    try {
      speechSynthesis.cancel();
      const vs = speechSynthesis.getVoices();
      const v = vs.find((x) => x.lang.replace('_', '-').toLowerCase() === lang.toLowerCase())
        || vs.find((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; if (v) u.voice = v;
      u.rate = Math.min(1.2, (st.rate || 1) * 0.98);
      u.onend = u.onerror = fin;
      speechSynthesis.speak(u);
    } catch { fin(); }
    setTimeout(fin, 1200 + text.length * 95);
  });
}

export const srAvailable = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);

/** Start listening. Returns {result: Promise<{alts:string[]}|{error}>, stop()}. */
export function listenSv(maxMs) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let stopFn = () => {};
  const result = new Promise((res) => {
    if (!SR) return res({ error: 'unsupported' });
    let done = false; let r;
    const fin = (v) => { if (done) return; done = true; try { r.abort(); } catch { /* */ } micUsed(); res(v); };
    try {
      r = new SR(); r.lang = 'sv-SE'; r.interimResults = false; r.continuous = false; r.maxAlternatives = 4;
      r.onresult = (e) => fin({ alts: [...e.results[0]].map((a) => a.transcript) });
      r.onerror = (e) => fin(e.error === 'no-speech' || e.error === 'aborted' ? { alts: [] } : { error: e.error || 'error' });
      r.onend = () => setTimeout(() => fin({ alts: [] }), 300);
      r.start();
    } catch (e) { return fin({ error: 'start' }); }
    stopFn = () => { try { r.stop(); } catch { /* */ } setTimeout(() => fin({ alts: [] }), 2500); };
    setTimeout(stopFn, maxMs);
  });
  return { result, stop: () => stopFn() };
}
