// Cuts pieces out of any MP3 (yours, whatever its bit rate) and joins them with pauses into one WAV track.
export const RATE = 24000;
const BIT1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], BIT2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const HZ = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
/** layer III frame at b[i] → {size, dur} or null */
function frame(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2) return null;
  const v = (b[i + 1] >> 3) & 3, br = b[i + 2] >> 4, hz = HZ[v]?.[(b[i + 2] >> 2) & 3]; if (v === 1 || !hz || !br || br === 15) return null;
  const n = v === 3 ? 1152 : 576; return { size: Math.floor(((n / 8) * (v === 3 ? BIT1 : BIT2)[br] * 1000) / hz) + ((b[i + 2] >> 1) & 1), dur: n / hz };
}
/** Where every frame starts; read in pieces, so a file of many hours is fine. → {at: [byte], dur: seconds per frame} */
async function index(blob) {
  const STEP = 4 << 20; const at = []; let dur = 0; let pos = 0;
  const head = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) pos = 10 + ((head[6] & 127) << 21 | (head[7] & 127) << 14 | (head[8] & 127) << 7 | (head[9] & 127));
  while (pos < blob.size - 4) {
    const b = new Uint8Array(await blob.slice(pos, pos + STEP).arrayBuffer()); let i = 0;
    while (i < b.length - 4) {
      const f = frame(b, i);
      if (!f || (!at.length && i + f.size + 4 < b.length && !frame(b, i + f.size))) { i++; continue; }
      if (!at.length) {                                         // the first frame may only hold information about the file
        const s = String.fromCharCode(...b.subarray(i, i + 48)); dur = f.dur; if (/Xing|Info/.test(s)) { i += f.size; at.push(-1); continue; }
      }
      at.push(pos + i); i += f.size;
    }
    pos += Math.max(i, 1);
  }
  if (at[0] === -1) at.shift();
  if (at.length < 10) throw new Error('not an MP3');
  return { at, dur };
}
const ctx = () => new OfflineAudioContext(1, 1, RATE);
export async function decode(bytes) {                          // → mono samples
  const a = await ctx().decodeAudioData(bytes); if (a.numberOfChannels === 1) return a.getChannelData(0);
  const l = a.getChannelData(0), r = a.getChannelData(1); return l.map((x, i) => (x + r[i]) / 2);
}
/** cutter(blob) → {cut(from, to) → samples, dur()}; the file is indexed the first time it is needed */
export function cutter(blob) {
  let ix = null; const get = () => (ix ??= index(blob).catch((e) => { ix = null; throw e; }));
  return {
    dur: async () => { const { at, dur } = await get(); return at.length * dur; },
    async cut(from, to) {
      const { at, dur } = await get(); const PRE = 10;        // a frame may need the ones before it
      const a = Math.max(0, Math.floor(from / dur) - PRE), z = Math.min(at.length - 1, Math.ceil(to / dur) + 1);
      const x = await decode(await blob.slice(at[a], z === at.length - 1 ? blob.size : at[z]).arrayBuffer());
      const s = Math.max(0, Math.round((from - a * dur) * RATE)); const y = x.slice(s, s + Math.round((to - from) * RATE)); const n = Math.min(480, y.length >> 1);
      for (let i = 0; i < n; i++) { y[i] *= i / n; y[y.length - 1 - i] *= i / n; }                                       // no clicks
      return y;
    },
  };
}
export const quiet = (s) => new Float32Array(Math.round(s * RATE));
/** samples → 16-bit (half the memory of the float samples; a phone has little) */
export const i16 = (x) => (x instanceof Int16Array ? x : Int16Array.from(x, (v) => Math.max(-1, Math.min(1, v)) * 32767));
export const length = (x) => x.length / RATE;
export function wav(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0); const v = new DataView(new ArrayBuffer(44)); const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  return new Blob([v.buffer, ...parts.map(i16)], { type: 'audio/wav' });
}
