// One audio track for a lesson or a drill, joined from the clips (js/listen/mp3.js), so it goes on with the screen off and can be saved.
import { clip } from '../listen/clips.js';
import { silence, seconds, toBlob } from '../listen/mp3.js';
import { stop } from '../core/audio.js';
import { h } from '../core/ui.js';
import { T } from './strings.js';

/** plan: [{f, id, line}] or [{gap: seconds}] or [{gapOf: factor, min}] (a pause as long as the clip before it, times factor)
 *  → {blob, marks: [{t, end, line}]} */
export async function track(plan) {
  const clips = await Promise.all(plan.map((x) => (x.id ? clip(x) : null)));
  const out = [silence(0.4)]; const marks = []; let t = 0.4; let last = 1;
  plan.forEach((x, i) => {
    const part = clips[i] || silence(x.gap ?? Math.max(x.min || 0, last * x.gapOf)); const d = seconds(part);
    if (clips[i]) { marks.push({ t, end: t + d, line: x.line }); last = d; }
    out.push(part); t += d;
  });
  return { blob: toBlob(out), marks };
}

/** The player with speed and "Save as MP3". onLine(line | -1) is called when another line starts. */
export function playerEl({ blob, marks }, name, onLine = () => {}) {
  const url = URL.createObjectURL(blob); let now = null;
  const audio = h('audio', { controls: true, src: url, preload: 'auto' }); audio.preservesPitch = true;
  const show = (l) => { if (l !== now) { now = l; onLine(l); } };
  audio.addEventListener('timeupdate', () => { const m = marks.find((x) => audio.currentTime < x.end); show(!audio.paused && m && audio.currentTime >= m.t - 0.3 ? m.line : -1); });
  audio.addEventListener('ended', () => show(-1));
  audio.addEventListener('play', stop);                           // not two voices at once
  const speed = h('select', { 'aria-label': T('speed'), onchange: (e) => { audio.defaultPlaybackRate = audio.playbackRate = +e.target.value; } },
    [0.75, 0.85, 1, 1.1].map((v) => h('option', { value: v, selected: v === 1 }, `${v}×`)));
  const el = h('div', { class: 'c-player' }, audio, h('div', { class: 'row' }, h('label', { class: 'muted small' }, T('speed') + ' ', speed), h('a', { class: 'link', download: name, href: url }, '⬇ ' + T('save'))));
  return { el, audio, close: () => { audio.pause(); URL.revokeObjectURL(url); } };
}
