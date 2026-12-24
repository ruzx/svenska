// DOM helpers, tappable sentences with a word popup (tap-to-translate), buttons and feedback.
import { getSettings } from './storage.js';
import { gloss, formLine } from './data.js';
import { say, stop } from './audio.js';
import { noteTap, addToDeck, model } from './model.js';
import { t } from '../i18n.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
/** Test mode (localStorage sv:test = "1"): expected answers are exposed as data attributes for tools/test_site.py. */
export const TEST = (() => { try { return localStorage.getItem('sv:test') === '"1"' || localStorage.getItem('sv:test') === '1'; } catch { return false; } })();
export function testAnswer(root, v) { if (TEST && root) root.dataset.answer = typeof v === 'string' ? v : JSON.stringify(v); }
export const L1 = (o) => (getSettings().gloss === 'ru' ? o.ru : o.en) || o.en;
export function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const pickRandom = (a) => a[Math.floor(Math.random() * a.length)];

/** Swedish sentence with tappable words. opts: {gap: tokenIndex, gapText, mark: tokenIndex, sid, tapped: Set, onTap} */
export function sentenceEl(D, s, opts = {}) {
  const el = h('p', { class: 'sv', lang: 'sv' });
  let pos = 0; const text = s.sv; let wi = -1;
  for (const tk of s.tk) {
    const [a, b, lid, tag, kind, pre] = tk;
    if (a > pos) el.append(text.slice(pos, a));
    wi++;
    const surface = text.slice(a, b);
    if (opts.gap === wi) {
      el.append(opts.gapEl || h('span', { class: 'gap' }, opts.gapText || '_____'));
    } else if (kind === 'w' && lid) {
      const w = h('span', { class: 'w' + (opts.mark === wi ? ' mark' : '') + (opts.unknownHint?.has(lid) ? ' new' : ''), 'data-l': lid, tabindex: 0 }, surface);
      w.addEventListener('click', (e) => { e.stopPropagation(); wordPopup(D, w, lid, { sid: s.id, pre, surface, tapped: opts.tapped, onTap: opts.onTap }); });
      w.addEventListener('keydown', (e) => { if (e.key === 'Enter') w.click(); });
      el.append(w);
    } else el.append(h('span', { class: kind === 'name' ? 'name' : '' }, surface));
    pos = b;
  }
  if (pos < text.length) el.append(text.slice(pos));
  return el;
}
// Words looked up during the current task before it was answered: a looked-up word was not remembered (see play.js).
export const peeked = new Set(); let answered = false;
export function startTask() { peeked.clear(); answered = false; }
let pop = null;
export function closePopup() { if (pop) { pop.remove(); pop = null; } }
document.addEventListener('click', (e) => { if (pop && !pop.contains(e.target)) closePopup(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopup(); });

export function wordPopup(D, anchor, lid, { sid, pre, surface, tapped, onTap } = {}) {
  closePopup();
  const x = D.L.get(lid); if (!x) return;
  if (tapped) tapped.add(lid);
  if (!answered) peeked.add(lid);
  noteTap(D, lid, sid); onTap?.(lid);
  const p = pre && D.L.get(pre);
  const inDeck = !!model().items['l:' + lid]?.mined;
  const add = h('button', { class: 'chip', onclick: (e) => { e.stopPropagation(); addToDeck(D, lid, sid); add.textContent = '✓ ' + t('added'); add.disabled = true; } },
    inDeck ? '✓ ' + t('added') : '+ ' + t('addWord'));
  if (inDeck) add.disabled = true;
  pop = h('div', { class: 'pop', role: 'dialog' },
    h('div', { class: 'pop-h' },
      h('b', { lang: 'sv' }, surface && surface.toLowerCase() !== x.l.toLowerCase() ? `${surface} → ${x.l}` : x.l),
      h('button', { class: 'icon', title: t('listen'), onclick: (e) => { e.stopPropagation(); say(x.l, { f: 'w', id: lid }); } }, '🔊')),
    h('div', { class: 'pop-forms', lang: 'sv' }, formLine(x)),
    h('div', { class: 'pop-g' }, gloss(D, x, getSettings().gloss)),
    p ? h('div', { class: 'pop-c' }, `${t('compound')}: ${p.l} (${gloss(D, p, getSettings().gloss)}) + ${x.l}`) : null,
    h('div', { class: 'pop-a' }, add));
  document.body.append(pop);
  const r = anchor.getBoundingClientRect(); const pw = Math.min(320, window.innerWidth - 16);
  pop.style.width = pw + 'px';
  pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)) + 'px';
  const top = r.bottom + 8 + window.scrollY;
  pop.style.top = top + 'px';
  requestAnimationFrame(() => {
    const pr = pop?.getBoundingClientRect(); if (!pr) return;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = (r.top + window.scrollY - pr.height - 8) + 'px';
  });
}

export function speakBtn(text, key, label) {
  return h('button', { class: 'speak', title: t('listen'), 'aria-label': t('listen'), onclick: (e) => { e.stopPropagation(); say(text, key); } }, label || '🔊');
}
export function slowBtn(text, key) {
  return h('button', { class: 'speak slow', title: t('slower'), onclick: (e) => { e.stopPropagation(); say(text, key, { rate: 0.75 }); } }, '🐢');
}
export function transToggle(s) {
  const tr = h('p', { class: 'tr', hidden: true }, L1(s));
  const b = h('button', { class: 'link', onclick: () => { tr.hidden = !tr.hidden; } }, t('showTranslation'));
  return h('div', { class: 'trwrap' }, b, tr);
}
/** Multiple-choice options; resolves with the chosen index. Number keys 1-9 pick one too. */
export function choices(container, labels, { lang, correct } = {}) {
  return new Promise((res) => {
    const box = h('div', { class: 'opts' });
    const pick = (i) => { document.removeEventListener('keydown', onKey); answered = true; res({ i, box }); };
    const onKey = (e) => {
      if (!box.isConnected) return document.removeEventListener('keydown', onKey);
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
      const i = +e.key - 1; if (i >= 0 && i < labels.length) { e.preventDefault(); pick(i); }
    };
    labels.forEach((l, i) => box.append(h('button', { class: 'opt', lang: lang || null, 'data-ok': TEST && i === correct ? '1' : null, onclick: () => pick(i) }, h('kbd', { 'aria-hidden': 'true' }, i + 1), l)));
    container.append(box); document.addEventListener('keydown', onKey);
  });
}
export function markChoices(box, chosen, correct) {
  [...box.children].forEach((b, i) => {
    b.disabled = true;
    if (i === correct) b.classList.add('ok');
    else if (i === chosen) b.classList.add('bad');
  });
}
let lastOk = false;   // result of the last feedback(); nextBtn auto-advances after a right answer
export function feedback(container, { ok, partial, title, notes = [], answer, extra }) {
  lastOk = !!ok; answered = true;
  const cls = ok ? 'fb ok' : partial ? 'fb partial' : 'fb bad';
  const el = h('div', { class: cls, role: 'status' },
    h('b', {}, title || (ok ? t('correct') : partial ? t('almost') : t('wrong'))),
    answer ? h('div', { class: 'ans' }, h('span', { class: 'muted' }, t('answerWas') + ' '), h('span', { lang: 'sv' }, answer)) : null,
    notes.length ? h('ul', {}, notes.map((n) => h('li', {}, n))) : null,
    extra || null);
  container.append(el);
  // on a phone the Next button is fixed at the bottom: keep the explanation above it
  requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  return el;
}
/** A big "Next" button; resolves when pressed (Enter works too). After a right answer (and with the autoNext
 *  setting) it fills up and continues by itself; any other click/key cancels that. Pass {auto:false} to never do so.
 *  dock: on phones the button sits at the bottom of the screen; alt: label of a second button (resolves with 'alt'). */
export function nextBtn(container, label, { auto, dock = true, alt } = {}) {
  const go = auto !== false && getSettings().autoNext && lastOk; lastOk = false;
  return new Promise((res) => {
    let timer = 0;
    const b = h('button', { class: 'btn primary next', onclick: () => { cleanup(); res(); } }, label || t('next'));
    const cancel = (e) => {
      if (!b.isConnected) return cleanup();
      if (e.type === 'keydown' && (e.key === 'Enter' || e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')) return;
      if (e.type === 'pointerdown' && b.contains(e.target)) return;
      clearTimeout(timer); b.classList.remove('auto');
      document.removeEventListener('pointerdown', cancel, true); document.removeEventListener('keydown', cancel, true);
    };
    const onKey = (e) => { if (!b.isConnected) return cleanup(); if (e.repeat) return; if (e.key === 'Enter' && !e.target.matches('input,textarea')) { e.preventDefault(); b.click(); } };
    const cleanup = () => { clearTimeout(timer); document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', cancel, true); document.removeEventListener('keydown', cancel, true); };
    setTimeout(() => document.addEventListener('keydown', onKey), 50);
    container.append(h('div', { class: 'row end' + (dock ? ' dock' : '') },
      alt ? h('button', { class: 'btn alt', onclick: () => { cleanup(); res('alt'); } }, alt) : null, b)); b.focus({ preventScroll: true });
    if (go) {
      const ms = container.querySelector('.opts button:disabled') ? 700 : 1200;   // multiple choice: snappier
      b.style.setProperty('--auto-ms', ms + 'ms'); b.classList.add('auto');
      timer = setTimeout(() => { if (b.isConnected) b.click(); }, ms);
      setTimeout(() => { document.addEventListener('pointerdown', cancel, true); document.addEventListener('keydown', cancel, true); }, 60);
    }
  });
}
export function textInput({ placeholder = '', multiline = false, sv = true } = {}) {
  const el = multiline ? h('textarea', { rows: 4, placeholder, lang: sv ? 'sv' : null, spellcheck: 'false', autocapitalize: 'sentences' })
    : h('input', { type: 'text', placeholder, lang: sv ? 'sv' : null, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off' });
  return el;
}
/** Small å ä ö keyboard for typing on PCs without a Swedish layout. */
export function swedishKeys(input) {
  const ins = (c) => {
    const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
    input.value = input.value.slice(0, s) + c + input.value.slice(e); input.focus();
    input.setSelectionRange(s + 1, s + 1); input.dispatchEvent(new Event('input'));
  };
  return h('div', { class: 'keys' }, ['å', 'ä', 'ö', 'é'].map((c) => h('button', { type: 'button', class: 'key', onclick: () => ins(c) }, c)));
}
export function stopAudio() { stop(); }
