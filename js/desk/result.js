// Result view: coloured line (tap a word to save it / see its meaning), shadowing with word highlight, auto-continue.
import { h } from '../core/ui.js';
import { tr } from './strings.js';
import { bankAdd, bankRemove, bankHas, cfg } from './store.js';
import { beep } from './engine.js';

/**
 * ctx: {reward, replay(slow), est(slow) seconds, lemmaOf(tok) -> lemma id|null, popup(anchorEl, lemmaId, surface), toast, openBank(), onBad(), ref, delay (ms), hasNext, done(action)}
 * actions passed to done: 'next' | 'again'
 */
export function renderResult(root, res, ctx) {
  const r = ctx.reward || { xp: 0, newLevel: res.level };
  let timer = null, shTimer = null, finished = false;
  const names = ['easy', 'normal', 'hard', 'expert'];
  const dn = (lv) => tr('diff' + (lv + 1));
  const stars = h('div', { class: 'dk-stars' }, res.skipped ? h('span', { class: 'ear' }, '👂') : [1, 2, 3].map((k) => h('span', { class: k <= res.stars ? 'on' : '', style: `animation-delay:${k * 0.15}s` }, '★')));
  const bits = [];
  if (!res.skipped) { bits.push(tr('nWords', { n: res.n })); if (res.mistakes) bits.push(tr('nWrong', { n: res.mistakes })); if (res.accents) bits.push(tr('nAccent', { n: res.accents })); if (res.hints) bits.push(tr('nRevealed', { n: res.hints })); if (res.clue) bits.push(tr('peeked')); }
  bits.push(res.t.toFixed(1) + ' s');
  const adapt = res.skipped ? '' : r.newLevel > res.level ? tr('adaptUp', { d: dn(r.newLevel) }) : r.newLevel < res.level ? tr('adaptDown', { d: dn(r.newLevel) }) : tr('adaptSame', { d: dn(res.level) });
  const fin = h('div', { class: 'dk-final', lang: 'sv' });
  res.toks.forEach((t, i) => {
    if (!t.w) { fin.append(t.t); return; }
    const sp = h('span', { 'data-i': i, class: t.st + (t.mode === 'key' ? ' kw' : '') + (bankHas('word', t.t) ? ' banked' : ''), tabindex: -1 }, t.t);
    sp.addEventListener('click', (e) => {
      e.stopPropagation(); stopAuto();
      if (bankHas('word', t.t)) { bankRemove('word', t.t); sp.classList.remove('banked'); ctx.toast?.(tr('removed', { w: t.t })); }
      else {
        bankAdd({ kind: 'word', text: t.t, ctx: res.text, why: 'tapped', ref: ctx.ref || '' }); sp.classList.add('banked'); ctx.toast?.('📒 ' + tr('saved', { w: t.t }));
        const lid = ctx.lemmaOf?.(t); if (lid) ctx.popup?.(sp, lid, t.t);
      }
      ctx.onBankChange?.();
    });
    fin.append(sp);
  });
  const spans = [...fin.querySelectorAll('span[data-i]')];
  const tip = h('div', { class: 'dk-tip' }, tr('tapSave'));
  const bar = h('i', {}); const ntxt = h('span', {});
  const nextBar = h('div', { class: 'dk-next e' + res.ease }, h('div', { class: 'bar' }, bar), ntxt);
  const b = (cls, label, sub, fn) => h('button', { type: 'button', class: 'dk-tb ' + cls, onclick: (e) => { e.stopPropagation(); stopAuto(); fn(); } }, h('span', {}, label), sub ? h('small', {}, sub) : null);
  const actions = h('div', { class: 'dk-actions' },
    b('go', '🗣 ' + tr('shadow'), tr('shadowSub') + ' (R)', () => shadow(false)),
    b('', '🐢', tr('slow') + ' (S)', () => shadow(true)),
    b('', '↻', tr('again') + ' (A)', () => finish('again')),
    b('', '📒', tr('bank') + ' (B)', () => ctx.openBank?.()),
    b('', '⚑', tr('badLine'), () => ctx.onBad?.()),
    b('primary', '⏭ ' + tr('nextBtn'), 'Space', () => finish('next')));
  const loot = h('div', { class: 'dk-loot' }, h('span', { class: 'xp' }, tr('xp', { n: r.xp })), ctx.streak > 1 ? h('span', {}, '🔥 ' + ctx.streak) : null, !res.skipped ? h('span', {}, res.pts + ' ' + tr('pts')) : null);
  const legend = !res.skipped ? h('div', { class: 'dk-legend' }, ...[['ok', 'lgCaught'], ['ok kw', 'lgFull'], ['accent', 'lgAccent'], ['hint', 'lgHint'], ['given', 'lgGiven'], ['banked', 'lgBanked']].map(([c, k]) => h('span', { class: c }, tr(k)))) : null;
  const view = h('div', { class: 'dk-res ' + (res.skipped ? 'skip' : res.stars >= 2 ? 'win' : res.stars === 1 ? 'meh' : 'loss') },
    stars, h('div', { class: 'dk-rhead' }, res.skipped ? tr('headSkip') : tr('head' + res.stars)), h('div', { class: 'dk-rsub' }, bits.join(' · ')),
    fin, legend, ctx.extra || null, adapt ? h('div', { class: 'dk-adapt' }, adapt) : null, loot, actions, tip, nextBar);
  root.replaceChildren(view);
  if (res.stars >= 2) beep([600, 1200], 0.2, 'square', 0.04);

  function stopAuto() { if (timer) { clearTimeout(timer); timer = null; bar.style.transition = 'none'; bar.style.width = '100%'; ntxt.textContent = tr('nextWait'); } }
  function finish(act) { if (finished) return; finished = true; clearTimeout(timer); clearInterval(shTimer); document.removeEventListener('keydown', onKey, true); ctx.done?.(act); }
  function shadow(slow) {
    clearInterval(shTimer); spans.forEach((s) => s.classList.remove('lit'));
    ctx.replay?.(slow);
    let tot = 0; const cum = spans.map((s) => (tot += s.textContent.length + 1));
    const est = ctx.est ? ctx.est(slow) : Math.max(1.2, tot / 14) / (slow ? 0.7 : 1); const t0 = Date.now();
    shTimer = setInterval(() => {
      const frac = (Date.now() - t0) / 1000 / est;
      spans.forEach((s, k) => s.classList.toggle('lit', cum[k] / tot <= frac + 0.02));
      if (frac >= 1) { clearInterval(shTimer); setTimeout(() => spans.forEach((s) => s.classList.remove('lit')), 600); }
    }, 60);
    tip.textContent = '🗣 ' + tr('shadowTip');
  }
  function onKey(e) {
    if (finished) return;
    if (document.querySelector('.dk-modal:not([hidden])')) return;
    if (e.target.matches?.('input[type=text], input[type=number], input[type=url], textarea, select')) return;
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
    const k = e.key.toLowerCase();
    if (e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); finish('next'); return; }
    stopAuto();                                    // any other key cancels auto-continue
    if (e.ctrlKey && k === 'b') { e.preventDefault(); ctx.onBad?.(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (k === 'r') { e.preventDefault(); shadow(e.shiftKey); }
    else if (k === 's') { e.preventDefault(); shadow(true); }
    else if (k === 'a') { e.preventDefault(); finish('again'); }
    else if (k === 'b') { e.preventDefault(); ctx.openBank?.(); }
  }
  document.addEventListener('keydown', onKey, true);
  const good = (res.stars >= 2 || res.skipped) && cfg().auto;
  if (good) {
    const wait = ctx.delay ?? (res.skipped ? 3300 : 1800);
    ntxt.textContent = tr('nextAuto');
    bar.style.transition = `width ${wait}ms linear`; requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = '100%'; }));
    timer = setTimeout(() => { timer = null; finish('next'); }, wait);
  } else { ntxt.textContent = tr('nextWait'); bar.style.width = '100%'; }
  if (ctx.autoShadow) setTimeout(() => shadow(false), 250);
  return { destroy() { finished = true; clearTimeout(timer); clearInterval(shTimer); document.removeEventListener('keydown', onKey, true); }, stopAuto };
}
