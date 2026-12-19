// Video adapters: YouTube IFrame API, a local <video>, or none (the subtitles are read with the browser voice).
// Every adapter: {kind, play(cue, {offset, rate}) -> Promise (resolves when the segment ended), stop(), destroy()}
import { h } from '../core/ui.js';
import { say, stop as stopSay } from '../core/audio.js';

export const PRE = 0.15, POST = 0.25;
export function ytId(url) {
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/.exec(url || '') || /^([\w-]{11})$/.exec((url || '').trim());
  return m ? m[1] : null;
}
let ytP = null;
/** Loads https://www.youtube.com/iframe_api. Rejects (never throws elsewhere) when offline / blocked / too slow. */
export function loadYT(timeout = 8000) {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return (ytP ??= new Promise((res, rej) => {
    const fail = (why) => { ytP = null; rej(new Error(why)); };
    const to = setTimeout(() => fail('timeout'), timeout);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { clearTimeout(to); prev?.(); window.YT?.Player ? res(window.YT) : fail('no YT'); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
    s.onerror = () => { clearTimeout(to); fail('load error'); }; document.head.append(s);
  }));
}

function segment(start, end, offset) { return [Math.max(0, start + offset - PRE), end + offset + POST]; }

export function noVideo() {
  return {
    kind: 'none', el: null,
    play(cue, { rate = 1 } = {}) { say(cue.text, null, { rate }).catch(() => {}); return Promise.resolve(); },
    stop() { stopSay(); }, destroy() { stopSay(); },
  };
}
export function localVideo(box, file) {
  const url = URL.createObjectURL(file);
  const v = h('video', { class: 'dk-video', controls: true, playsinline: true, preload: 'auto', src: url });
  box.replaceChildren(v); let tok = 0, iv = null;
  const adapter = {
    kind: 'local', el: v,
    play(cue, { offset = 0, rate = 1 } = {}) {
      stopSay(); clearInterval(iv); const my = ++tok; const [a, b] = segment(cue.start, cue.end, offset);
      return new Promise((res) => {
        const go = () => {
          v.currentTime = a; v.playbackRate = rate; v.play().catch(() => res());
          iv = setInterval(() => { if (my !== tok) { clearInterval(iv); return res(); } if (v.currentTime >= b || v.ended) { clearInterval(iv); v.pause(); res(); } }, 40);
        };
        if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
      });
    },
    stop() { tok++; clearInterval(iv); try { v.pause(); } catch { /* */ } },
    destroy() { adapter.stop(); URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); },
  };
  return adapter;
}
/** Resolves to an adapter, or rejects when the YouTube API cannot be loaded. */
export async function youTube(box, id) {
  const YT = await loadYT();
  const holder = h('div', { id: 'dk-yt' }); box.replaceChildren(h('div', { class: 'dk-video yt' }, holder));
  const player = await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('player timeout')), 10000);
    const p = new YT.Player(holder, { videoId: id, playerVars: { rel: 0, playsinline: 1, modestbranding: 1 }, events: { onReady: () => { clearTimeout(to); res(p); }, onError: () => { clearTimeout(to); rej(new Error('player error')); } } });
  });
  let tok = 0, iv = null;
  const adapter = {
    kind: 'youtube', el: box,
    play(cue, { offset = 0, rate = 1 } = {}) {
      stopSay(); clearInterval(iv); const my = ++tok; const [a, b] = segment(cue.start, cue.end, offset);
      return new Promise((res) => {
        try {
          const rates = player.getAvailablePlaybackRates?.() || [0.25, 0.5, 0.75, 1];
          player.setPlaybackRate(rates.reduce((p, c) => (Math.abs(c - rate) < Math.abs(p - rate) ? c : p), 1));
          player.seekTo(a, true); player.playVideo();
        } catch { return res(); }
        const t0 = Date.now();
        iv = setInterval(() => {
          if (my !== tok || Date.now() - t0 > (b - a) * 3000 + 8000) { clearInterval(iv); return res(); }
          let t = 0; try { t = player.getCurrentTime(); } catch { /* */ }
          if (t >= b && Date.now() - t0 > 400) { clearInterval(iv); try { player.pauseVideo(); } catch { /* */ } res(); }
        }, 60);
      });
    },
    stop() { tok++; clearInterval(iv); try { player.pauseVideo(); } catch { /* */ } },
    destroy() { adapter.stop(); try { player.destroy(); } catch { /* */ } },
  };
  return adapter;
}
