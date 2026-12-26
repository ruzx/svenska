// localStorage wrapper (never throws) + settings.
const PREFIX = 'sv:';
export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(PREFIX + key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* full or blocked */ } },
  del(key) { try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ } },
  keys() { try { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)); } catch { return []; } },
};
const DEFAULTS = {
  ui: 'en',          // interface language: en | ru
  gloss: 'en',       // translation language for words and sentences: en | ru
  minutes: 15,       // session length
  rate: 1,           // voice speed 0.7 … 1.2
  audio: 'auto',     // auto = generated clips if present, else browser voice; browser = always browser voice
  voice: '',         // preferred browser voice name
  muted: false,
  autoplay: true,    // read sentences aloud automatically in exercises
  fx: true,          // small signals and moving words
  talkHide: false,   // puzzle stories: hide the text until asked
  autoNext: true,    // continue by itself ~1 s after a right answer
};
export const getSettings = () => ({ ...DEFAULTS, ...store.get('settings', {}) });
export const saveSettings = (s) => store.set('settings', { ...getSettings(), ...s });
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
