// Reading mode: the text of a chapter (or of a part of your own book) to read at your own pace.
// Tap a word for its meaning; "EN" shows the English of a line; ▶ starts listening from that line.
// English can be shown under every line, under the hard lines only (as many new words as "English during the story"), or not at all.
import { h, L1, sentenceEl, closePopup } from '../core/ui.js';
import { newWords } from './tracks.js';
import { T } from './strings.js';

export function reader(app, D, b, c, P, { at = 0, listen, back, remember }) {
  closePopup?.();
  const min = P.help || 3;
  const hard = new Set(c.s.map((s, i) => i).filter((i) => newWords(D, c.s[i]) >= min));
  const shown = new Set();                                         // lines opened with "EN"
  const en = (s) => s.en || L1(s) || '';
  const body = h('div', { class: 'rd-text' });
  const mode = h('select', { name: 'readEn', 'aria-label': T('readEn'), onchange: (e) => { P.readEn = e.target.value; remember?.(); draw(); } },
    [['off', T('readEnOff')], ['hard', T('readEnHard', { n: min })], ['all', T('readEnAll')]].map(([v, t]) => h('option', { value: v, selected: (P.readEn || 'hard') === v }, t)));
  const line = (s, i) => {
    const open = (P.readEn === 'all') || (P.readEn !== 'off' && hard.has(i)) || shown.has(i);
    const tr = open && en(s) ? h('p', { class: 'rd-en' }, en(s)) : null;
    const enB = en(s) ? h('button', { class: 'icon rd-b', title: T('readShow'), 'aria-label': T('readShow'), onclick: () => { shown.has(i) ? shown.delete(i) : shown.add(i); el.replaceWith(line(s, i)); } }, 'EN') : null;
    const el = h('div', { class: 'rd-s' + (hard.has(i) ? ' hard' : ''), 'data-i': i },
      h('div', { class: 'rd-line' }, sentenceEl(D, s), h('span', { class: 'rd-tools' }, enB,
        listen ? h('button', { class: 'icon rd-b', title: T('readFrom'), 'aria-label': T('readFrom'), onclick: () => listen(i) }, '▶') : null)), tr);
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
    h('div', { class: 'row rd-head' }, h('button', { class: 'btn', id: 'readBack', onclick: back }, '← ' + T('readBack')),
      h('h2', { lang: 'sv' }, c.own ? `${b.title} · ${T('part', { n: (b.ch.indexOf(c) + 1) || 1 })}` : c.title || b.title), mode),
    h('p', { class: 'muted small' }, T('readHint')), body));
  const to = body.querySelector(`[data-i="${at}"]`); if (at > 0 && to) to.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
}
