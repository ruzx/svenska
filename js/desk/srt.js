// SRT / WebVTT / plain-text subtitle parser. Returns [{start, end, text}] (seconds; null for untimed plain text).
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ', '&lrm;': '', '&rlm;': '' };
const TIME = /((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})/;
export function parseTime(s) {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/.exec(s.trim()); if (!m) return null;
  return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + +('0.' + m[4].padEnd(3, '0'));
}
export function cleanLine(l) {
  return l.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|lrm|rlm|#39);/g, (e) => ENT[e] ?? e).replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/^\s*[-–—]\s+/, '').replace(/\s+/g, ' ').trim();
}
export function parseSubs(raw) {
  const src = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = src.split(/\n{2,}/);
  const cues = []; let prevLines = new Set(); let any = false;
  for (const b of blocks) {
    const lines = b.split('\n').map((x) => x.replace(/\s+$/, '')); const ti = lines.findIndex((l) => TIME.test(l));
    if (ti < 0) continue;       // WEBVTT header, X-TIMESTAMP-MAP, NOTE, STYLE, REGION, numbers without times …
    any = true;
    const m = TIME.exec(lines[ti]); const start = parseTime(m[1]), end = parseTime(m[2]);
    const ls = lines.slice(ti + 1).map(cleanLine).filter(Boolean);
    const fresh = ls.filter((l) => !prevLines.has(l));             // YouTube auto-captions repeat the previous line
    prevLines = new Set(ls);
    if (!fresh.length) continue;
    const text = fresh.join(' ');
    cues.push({ start, end: Math.max(end, start + 0.2), text });
  }
  if (any) return cues;
  // plain text: one cue per non-empty line, no timing
  return src.split('\n').map(cleanLine).filter((l) => l && !/^WEBVTT/i.test(l) && !/^\d+$/.test(l)).map((text) => ({ start: null, end: null, text }));
}
export const wordCount = (t) => (t.match(/[\p{L}\p{N}]+/gu) || []).length;
/** auto-skip rules → true when the cue should be skipped */
export function autoSkips(cues, rules) {
  const seen = new Set();
  return cues.map((c) => {
    const n = wordCount(c.text); let skip = false;
    if (rules.few && n < 3) skip = true;
    if (rules.non && (/^[\s♪♫♬#*\-–—.…]*$/u.test(c.text) || /^[\s♪♫♬]*[[(（【][^\])）】]*[\])）】][\s♪♫♬.]*$/u.test(c.text) || !/[\p{L}]/u.test(c.text))) skip = true;
    if (rules.long && n > 20) skip = true;
    const k = c.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (rules.dup && seen.has(k)) skip = true;
    seen.add(k);
    return skip;
  });
}
