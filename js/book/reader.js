// Reading mode: the text of a chapter (or of a part of your own book) to read at your own pace.
// Tap a word for its meaning; "EN" shows the English of a line; ▶ reads aloud from that line: the line being read is marked and kept
// in view (after you scroll yourself, it waits a few seconds). 🎧 opens the full player (words, marks, questions) from the current line.
// English can be shown under every line, under the hard lines only (as many new words as "English during the story"), or not at all.
import { h, L1, sentenceEl, closePopup } from '../core/ui.js';
import { newWords } from './tracks.js';
import { T } from './strings.js';

export function reader(app, D, b, c, P, { at = 0, listen, back, remember, track }) {
  closePopup?.();
  const au = new Audio(); au.preservesPitch = true; let tr = null; let cur = -1; let touched = 0;
  const onScroll = () => { touched = Date.now(); };
  const playB = h('button', { class: 'btn primary', id: 'readPlay', onclick: () => (au.paused ? play(cur >= 0 ? cur : at) : au.pause()) }, '▶ ' + T('readListen'));
  async function play(i) {
    if (!tr) {
      playB.disabled = true; playB.textContent = '… ' + T('preparing');
      try { tr = await track(); au.src = URL.createObjectURL(tr.blob); } catch (e) { console.warn('read', e); playB.textContent = '✕'; return; } finally { playB.disabled = false; }
    }
    const g = tr.segs.find((x) => x.i === i && x.first) || tr.segs.find((x) => x.i === i); au.currentTime = g ? g.t : tr.t0 || 0; au.playbackRate = P.speed || 1;
    touched = 0; mark(i); au.play().catch(() => { playB.textContent = '▶ ' + T('readListen'); });
  }
  au.onplay = () => { playB.textContent = '⏸ ' + T('readPause'); };
  au.onpause = () => { playB.textContent = '▶ ' + T('readListen'); };
  au.ontimeupdate = () => {
    if (!tr) return; const g = tr.segs.find((x) => au.currentTime < x.end);
    if (g && g.i !== undefined && g.i !== cur) mark(g.i);
    if ((tr.own && au.currentTime >= tr.dur - 0.05) || !g) au.pause();
  };
  function mark(i) {
    body.querySelector('.rd-s.now')?.classList.remove('now'); cur = i; const el = body.querySelector(`[data-i="${i}"]`); if (!el) return; el.classList.add('now');
    if (Date.now() - touched > 4000) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function leave() { au.pause(); if (au.src) URL.revokeObjectURL(au.src); removeEventListener('wheel', onScroll); removeEventListener('touchmove', onScroll); back(); }
  addEventListener('wheel', onScroll, { passive: true }); addEventListener('touchmove', onScroll, { passive: true });
  const min = P.help || 3;
  const hard = new Set(c.s.map((s, i) => i).filter((i) => newWords(D, c.s[i]) >= min));
  const shown = new Set();                                         // lines opened with "EN"
  const en = (s) => s.en || L1(s) || '';
  const body = h('div', { class: 'rd-text' });
  const mode = h('select', { name: 'readEn', 'aria-label': T('readEn'), onchange: (e) => { P.readEn = e.target.value; remember?.(); draw(); } },
    [['off', T('readEnOff')], ['hard', T('readEnHard', { n: min })], ['all', T('readEnAll')]].map(([v, t]) => h('option', { value: v, selected: (P.readEn || 'hard') === v }, t)));
  const line = (s, i) => {
    const open = (P.readEn === 'all') || (P.readEn !== 'off' && hard.has(i)) || shown.has(i);
    const trn = open && en(s) ? h('p', { class: 'rd-en' }, en(s)) : null;
    const enB = en(s) ? h('button', { class: 'icon rd-b', title: T('readShow'), 'aria-label': T('readShow'), onclick: () => { shown.has(i) ? shown.delete(i) : shown.add(i); el.replaceWith(line(s, i)); } }, 'EN') : null;
    const el = h('div', { class: 'rd-s' + (hard.has(i) ? ' hard' : '') + (i === cur ? ' now' : ''), 'data-i': i },
      h('div', { class: 'rd-line' }, sentenceEl(D, s), h('span', { class: 'rd-tools' }, enB,
        track ? h('button', { class: 'icon rd-b', title: T('readFrom'), 'aria-label': T('readFrom'), onclick: () => play(i) }, '▶') : null)), trn);
    return el;
  };
  function draw() {
    const out = []; let p = h('div', { class: 'rd-p' });
    c.s.forEach((s, i) => {
      const gap = i && s.t !== undefined && c.s[i - 1].end !== undefined && s.t - c.s[i - 1].end > 1.6;
      if (i && (gap || c.parts?.some((x) => x.at === i))) { out.push(p); p = h('div', { class: 'rd-p' }); }
      p.append(line(s, i));
    });
    out.push(p); body.replaceChildren(...out);
  }
  draw();
  app.replaceChildren(h('section', { class: 'rd' },
    h('div', { class: 'row rd-head' }, h('button', { class: 'btn', id: 'readBack', onclick: leave }, '← ' + T('readBack')),
      h('h2', { lang: 'sv' }, c.own ? `${b.title} · ${T('part', { n: (b.ch.indexOf(c) + 1) || 1 })}` : c.title || b.title), mode),
    h('div', { class: 'row rd-bar' }, track ? playB : null, listen ? h('button', { class: 'btn', id: 'readPlayer', onclick: () => { au.pause(); listen(cur >= 0 ? cur : at); } }, '🎧 ' + T('readPlayer')) : null),
    h('p', { class: 'muted small' }, T('readHint')), body));
  const to = body.querySelector(`[data-i="${at}"]`); if (at > 0 && to) to.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
}
