// Joins MP3 clips and silence into one track without decoding them. That works because every clip of this site has the same
// format (mono, 24 kHz, 48 kbit/s constant): each frame is 144 bytes and lasts 24 ms. One ordinary audio track is what keeps
// playing when the phone screen is off, and it can be saved as a file.
export const FRAME = 144, FRAME_S = 0.024;
const HEAD = [0xff, 0xf3];                    // MPEG-2 layer III, no CRC
const isFrame = (b, i) => b[i] === HEAD[0] && b[i + 1] === HEAD[1] && (b[i + 2] & 0xfc) === 0x64;   // 48 kbit/s, 24 kHz

/** Where the sound starts: after an ID3 tag, if some program put one in front. */
export const tagSize = (b) => (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) : 0);

/** The sound frames of an MP3 file: without the ID3 tag and the encoder's info frame. null = another format. */
export function framesOf(buffer) {
  const b = new Uint8Array(buffer); let i = tagSize(b);
  while (i < b.length - 4 && !isFrame(b, i)) i++;
  const tag = String.fromCharCode(...b.subarray(i + 13, i + 17));       // after the 4-byte header and 9 bytes of side info
  if (tag === 'Info' || tag === 'Xing') i += FRAME;
  let n = 0; while (i + (n + 1) * FRAME <= b.length && isFrame(b, i + n * FRAME)) n++;
  return n ? b.subarray(i, i + n * FRAME) : null;
}
const silent = (() => { const f = new Uint8Array(FRAME); f.set([0xff, 0xf3, 0x64, 0xc4]); return f; })();   // an empty frame
export function silence(seconds) {
  const n = Math.max(1, Math.round(seconds / FRAME_S)); const out = new Uint8Array(n * FRAME);
  for (let i = 0; i < n; i++) out.set(silent, i * FRAME);
  return out;
}
export const seconds = (frames) => (frames.length / FRAME) * FRAME_S;
export const toBlob = (parts) => new Blob(parts, { type: 'audio/mpeg' });
