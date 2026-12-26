// Grammar & production: choose the form, put words in order (V2/inversion/BIFF feedback), translate L1 → Swedish.
import { h, testAnswer, sentenceEl, choices, markChoices, feedback, nextBtn, textInput, swedishKeys, speakBtn, shuffle, L1 } from '../core/ui.js';
import { checkSentence, words } from '../core/check.js';
import { say, sfx } from '../core/audio.js';
import { getSettings } from '../core/storage.js';
import { t } from '../i18n.js';
import { head, wordTok, surf, skey, capFirst } from './common.js';

function grammarNote(D, gid) {
  const g = D.G.get(gid); if (!g) return null;
  const ru = document.documentElement.lang === 'ru';
  return h('div', { class: 'gnote' }, h('b', {}, ru ? g.ru : g.en), h('div', { html: ru ? g.ex_ru : g.ex_en }));
}
const PREPS = ['i', 'på', 'om', 'för', 'hos', 'till', 'från', 'med', 'efter', 'sedan', 'vid'];
const POSS = ['sin', 'sitt', 'sina', 'hans', 'hennes', 'deras'];

/** Choose the right form of a word (or article / preposition) in a sentence. */
export async function form(ctx, task) {
  const { D, root } = ctx; const s = task.sentence; const wi = task.wi;
  const tk = wordTok(s, wi); const ans = surf(s, tk); const low = ans.toLowerCase(); const x = D.L.get(tk[2]);
  head(root, 'tForm', t('formQ'));
  const card = h('div', { class: 'card' }, sentenceEl(D, s, { gap: wi, sid: s.id }), h('p', { class: 'tr' }, L1(s)));
  root.append(card);
  let opts;
  if (low === 'en' || low === 'ett') opts = ['en', 'ett'];
  else if (POSS.includes(low)) opts = shuffle(POSS.filter((p) => p !== low)).slice(0, 2).concat(low);
  else if (x && x.p === 'prep') opts = shuffle(PREPS.filter((p) => p !== low)).slice(0, 3).concat(low);
  else {
    const fs = [...new Set(Object.entries(x.f).filter(([tg]) => !tg.startsWith('part') && tg !== 'alt' && tg !== 'gen' && tg !== 'pass.inf').map(([, v]) => v.toLowerCase()))];
    opts = shuffle(fs.filter((f) => f !== low)).slice(0, 3).concat(low);
  }
  opts = shuffle([...new Set(opts)]).map((o) => (wi === 0 ? capFirst(o) : o));
  const shown = wi === 0 ? capFirst(low) : low;
  const { i, box } = await choices(root, opts, { lang: 'sv', correct: opts.indexOf(shown) });
  const correct = opts.indexOf(shown); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  card.replaceChildren(h('div', { class: 'row' }, sentenceEl(D, s, { mark: wi, sid: s.id }), speakBtn(s.sv, skey(s))), h('p', { class: 'tr' }, L1(s)));
  say(s.sv, skey(s));
  feedback(root, { ok, answer: ans, extra: ok ? null : grammarNote(D, task.grammar) });
  await nextBtn(root);
  const out = [{ key: 'g:' + task.grammar, y: ok ? 1 : 0, act: 'form', sentenceId: s.id }];
  if (x) out.push({ key: 'l:' + x.id, y: ok ? 1 : 0.5, act: 'form', primary: false });
  return out;
}

// ---------- word order ----------
const POSSESSIVE = new Set(['min_pron', 'din_pron', 'sin_pron', 'vaar_pron', 'er_pron', 'hans_pron', 'hennes_pron', 'deras_pron', 'dess_pron']);
export function groups(D, s) {
  const W = s.tk.filter((tk) => tk[4] !== 'p');
  const out = []; let cur = [];
  W.forEach((tk, i) => {
    cur.push(i);
    const x = D.L.get(tk[2]); const p = x?.p; const nx = W[i + 1]; const np = nx && D.L.get(nx[2])?.p;
    const low = surf(s, tk).toLowerCase();
    let attach = false;
    if (!nx) attach = false;
    else if (p === 'det' || p === 'num' || POSSESSIVE.has(tk[2])) attach = np === 'n' || np === 'adj' || np === 'num';
    else if ((low === 'den' || low === 'det' || low === 'de') && (np === 'adj')) attach = true;
    else if (p === 'adj' && (np === 'n' || np === 'adj')) attach = true;
    else if (p === 'prep' && np && np !== 'v' && np !== 'sub' && np !== 'conj') attach = true;
    if (!attach) { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  // keep it manageable: merge adjacent small groups from the end while > 8
  while (out.length > 8) { const a = out.pop(); out[out.length - 1] = out[out.length - 1].concat(a); }
  if (out.length < 3) return W.map((tk) => surf(s, tk));
  return out.map((g) => g.map((i) => surf(s, W[i])).join(' '));
}
/** The fewest words that have to move to get the right order (the others already stand in a rising row). */
export function misplaced(order) {
  const best = order.map(() => 1), prev = order.map(() => -1);
  for (let i = 0; i < order.length; i++) for (let j = 0; j < i; j++) if (order[j] < order[i] && best[j] + 1 > best[i]) { best[i] = best[j] + 1; prev[i] = j; }
  const keep = new Set(); for (let i = best.indexOf(Math.max(...best)); i >= 0; i = prev[i]) keep.add(order[i]);
  return order.filter((x) => !keep.has(x));
}
/** Shows a wrong answer turning into the right one: the misplaced words glow and slide to their place. */
async function moveHome(line, picked) {
  const tiles = [...line.querySelectorAll('.tile')]; const wrong = new Set(misplaced(picked)); const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  tiles.forEach((b, k) => b.classList.toggle('moves', wrong.has(picked[k]))); await pause(450);
  const from = tiles.map((b) => b.getBoundingClientRect()); const end = line.querySelector('.end');
  tiles.map((b, k) => [picked[k], b]).sort((a, b) => a[0] - b[0]).forEach(([, b]) => line.insertBefore(b, end)); sfx.move();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !tiles[0]?.animate) return;
  tiles.forEach((b, k) => { const to = b.getBoundingClientRect(); b.animate([{ transform: `translate(${from[k].left - to.left}px,${from[k].top - to.top}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3,.8,.3,1)' }); });
  await pause(700);
}
export async function reorder(ctx, task) {
  const { D, root } = ctx; const s = task.sentence;
  head(root, 'tReorder', t('reorderQ'));
  const gs = groups(D, s).map((g, i) => {
    const first = i === 0; const isName = s.tk.find((tk) => surf(s, tk) === g.split(' ')[0])?.[4] === 'name';
    return first && !isName && g.split(' ')[0] !== 'I' ? g[0].toLowerCase() + g.slice(1) : g;
  });
  let order = shuffle(gs.map((_, i) => i));
  for (let k = 0; k < 5 && order.every((v, i) => v === i); k++) order = shuffle(order);
  const end = (s.sv.match(/[.!?]$/) || ['.'])[0];
  const line = h('div', { class: 'line' }); const bank = h('div', { class: 'bank' });
  root.append(h('div', { class: 'card' }, h('p', { class: 'tr big2' }, L1(s)), line, bank));
  const picked = [];
  const render = () => {
    line.replaceChildren(...picked.map((gi, k) => h('button', { class: 'tile in', lang: 'sv', onclick: () => { picked.splice(k, 1); render(); } }, gs[gi])), picked.length ? h('span', { class: 'end' }, end) : '');
    bank.replaceChildren(...order.map((gi, k) => h('button', { class: 'tile', lang: 'sv', disabled: picked.includes(gi), onclick: () => { picked.push(gi); render(); } }, h('kbd', { 'aria-hidden': 'true' }, k + 1), gs[gi])));
  };
  render(); testAnswer(root, gs);
  const btns = h('div', { class: 'row end dock' });
  await new Promise((done) => {
    const check = () => { if (picked.length === gs.length) { document.removeEventListener('keydown', onKey); done(); } };
    const go = h('button', { class: 'btn primary', onclick: check }, t('check'));
    // keyboard: number = pick that tile, Backspace = undo, Enter = check
    const onKey = (e) => {
      if (!line.isConnected) return document.removeEventListener('keydown', onKey);
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const gi = order[+e.key - 1];
      if (gi !== undefined) { if (!picked.includes(gi)) { picked.push(gi); render(); } }
      else if (e.key === 'Backspace') { picked.pop(); render(); }
      else if (e.key === 'Enter' && picked.length === gs.length) check();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    btns.append(h('button', { class: 'btn', onclick: () => { picked.length = 0; render(); } }, '↺'), go);
    root.append(btns);
  });
  btns.remove();
  const ans = capFirst(picked.map((gi) => gs[gi]).join(' ')) + end;
  const r = checkSentence(D, ans, s.sv);
  [...line.children].forEach((b) => { b.disabled = true; });
  r.ok ? sfx.correct() : sfx.soft();
  if (!r.ok && getSettings().fx) await moveHome(line, picked);
  say(s.sv, skey(s));
  const gid = task.grammar || (s.g.includes('subclause') ? 'subclause' : s.g.includes('inversion') ? 'inversion' : s.g.includes('question') ? 'question' : 'v2');
  feedback(root, { ok: r.ok, answer: s.sv, notes: r.ok ? [] : r.notes, extra: r.ok ? null : grammarNote(D, gid) });
  await nextBtn(root);
  const out = [{ key: 'g:' + gid, y: r.ok ? 1 : 0, act: 'reorder', sentenceId: s.id }];
  for (const g of s.g) if (g !== gid && ['v2', 'inversion', 'subclause', 'question', 'neg_main', 'indirect_q'].includes(g)) out.push({ key: 'g:' + g, y: r.ok ? 1 : 0, act: 'reorder', primary: false });
  return out;
}

/** Translate L1 → Swedish, with diagnostic feedback. */
export async function translate(ctx, task) {
  const { D, root } = ctx; const s = task.sentence;
  head(root, 'tTranslate', t('translateQ'));
  const inp = textInput({ multiline: true, placeholder: '…' }); inp.rows = 2;
  root.append(h('div', { class: 'card' }, h('p', { class: 'big2' }, L1(s))), inp, swedishKeys(inp)); testAnswer(root, s.sv);
  inp.focus();
  const btns = h('div', { class: 'row end' });
  const val = await new Promise((done) => {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(inp.value); } });
    btns.append(h('button', { class: 'btn', onclick: () => done('') }, t('iDontKnow')), h('button', { class: 'btn primary', onclick: () => done(inp.value) }, t('check')));
    root.append(btns);
  });
  btns.remove(); inp.disabled = true;
  const r = checkSentence(D, val, s.sv);
  r.ok ? sfx.correct() : sfx.soft();
  say(s.sv, skey(s));
  let y = r.y;
  const also = !r.ok && val.trim() ? h('button', { class: 'link', onclick: () => { y = Math.max(y, 0.8); also.textContent = '✓'; also.disabled = true; } }, t('alsoRight')) : null;
  feedback(root, { ok: r.ok, partial: !r.ok && r.y > 0, answer: s.sv, notes: r.notes, extra: h('div', {}, diffView(r.ops), also) });
  await nextBtn(root);
  const gid = task.grammar || s.g[0];
  const out = [];
  if (gid) out.push({ key: 'g:' + gid, y, act: 'translate', sentenceId: s.id });
  for (const l of s.lemmas) out.push({ key: 'l:' + l, y: y >= 0.5 ? 1 : (words(val).some((w) => (D.F.get(w) || []).some((c) => c.id === l)) ? 0.7 : 0.2), act: 'translate', primary: l === task.lemma, sentenceId: s.id });
  return out;
}
export function diffView(ops) {
  if (!ops || !ops.length) return null;
  return h('p', { class: 'diff', lang: 'sv' }, ops.map((o) => {
    if (o.op === 'eq') return h('span', { class: o.kind === 'eq' ? 'd-eq' : 'd-typo' }, o.want + ' ');
    if (o.op === 'sub') return h('span', {}, h('s', { class: 'd-del' }, o.got), ' ', h('span', { class: 'd-ins' }, o.want), ' ');
    if (o.op === 'del') return h('span', { class: 'd-ins' }, o.want + ' ');
    return h('s', { class: 'd-del' }, o.got + ' ');
  }));
}
