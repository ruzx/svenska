// The friendly "level path" (never a score): 12 named steps, current position, words known.
import { h } from './core/ui.js';
import { t, STEPS, stepOf } from './i18n.js';
import { getSettings } from './core/storage.js';

export function pathEl(theta, { from = null, words = null, compact = false } = {}) {
  const ru = getSettings().ui === 'ru';
  const { i, frac } = stepOf(theta);
  const prev = from != null ? stepOf(from) : null;
  const dots = STEPS.map((s, k) => h('li', { class: 'pstep' + (k < i ? ' done' : '') + (k === i ? ' here' : '') + (prev && k === prev.i && prev.i !== i ? ' was' : ''), title: `${ru ? s.ru : s.en} (${s.cefr})` },
    h('span', { class: 'dot' }, k === i ? '★' : k < i ? '✓' : ''),
    compact ? null : h('span', { class: 'plabel' }, ru ? s.ru : s.en)));
  const cur = STEPS[i]; const nxt = STEPS[Math.min(STEPS.length - 1, i + 1)];
  return h('section', { class: 'path' + (compact ? ' compact' : '') },
    h('div', { class: 'path-h' }, h('h3', {}, t('path')), h('span', { class: 'muted' }, t('step', { n: i + 1, m: STEPS.length }))),
    h('div', { class: 'path-cur' }, h('b', {}, ru ? cur.ru : cur.en), h('span', { class: 'cefr' }, cur.cefr)),
    h('ol', { class: 'psteps' }, dots),
    h('div', { class: 'pbar' }, h('div', { class: 'pfill', style: `width:${Math.round(frac * 100)}%` })),
    h('p', { class: 'muted small' }, i < STEPS.length - 1 ? t('nextStep', { s: ru ? nxt.ru : nxt.en }) : '', words ? ' · ' + t('words', { n: words.toLocaleString() }) : ''));
}
