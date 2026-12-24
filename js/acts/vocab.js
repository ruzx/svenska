// Vocabulary activities: new word in context (sentence mining), meaning, cloze (choice / typing), recall, chunks.
import { h, testAnswer, sentenceEl, choices, markChoices, feedback, nextBtn, textInput, swedishKeys, speakBtn, transToggle, shuffle, L1 } from '../core/ui.js';
import { gloss, formLine } from '../core/data.js';
import { checkWord, words, synonymOf } from '../core/check.js';
import { say, sfx } from '../core/audio.js';
import { getSettings } from '../core/storage.js';
import { t } from '../i18n.js';
import { head, wordIndex, wordTok, surf, similar, autoplay, skey, capFirst } from './common.js';

const G = () => getSettings().gloss;

/** New word met in a sentence (i+1). */
export async function intro(ctx, task) {
  const { D, root } = ctx; const x = D.L.get(task.lemma); const s = task.sentence;
  head(root, 'tIntro', t('newWord'));
  const wi = wordIndex(s, x.id);
  root.append(h('div', { class: 'card' },
    h('div', { class: 'row' }, sentenceEl(D, s, { mark: wi, sid: s.id }), speakBtn(s.sv, skey(s))),
    h('div', { class: 'newword' },
      h('div', { class: 'big', lang: 'sv' }, x.p === 'n' && x.g ? `${x.g} ${x.l}` : x.l, ' ', speakBtn(x.l, { f: 'w', id: x.id })),
      h('div', { class: 'forms', lang: 'sv' }, formLine(x)),
      h('div', { class: 'gl' }, gloss(D, x, G()))),
    h('p', { class: 'tr' }, L1(s))));
  autoplay(s, skey(s));
  const r = await nextBtn(root, t('gotIt'), { auto: false, alt: t('knowIt') });
  if (r === 'alt') { ctx.planner?.claim(task); return []; }      // not a new word: a typing task checks it soon
  return [{ key: 'l:' + x.id, y: 1, act: 'intro', sentenceId: s.id, hinted: true }];
}

/** Recognition: what does the marked word mean? */
export async function meaning(ctx, task) {
  const { D, root } = ctx; const x = D.L.get(task.lemma); const s = task.sentence;
  head(root, 'tMeaning', t('meaningQ'));
  const wi = wordIndex(s, x.id);
  root.append(h('div', { class: 'card' }, h('div', { class: 'row' }, sentenceEl(D, s, { mark: wi, sid: s.id }), speakBtn(s.sv, skey(s)))));
  autoplay(s, skey(s));
  const opts = shuffle([x, ...similar(D, x, 3)]);
  const labels = opts.map((o) => gloss(D, o, G()));
  const { i, box } = await choices(root, labels, { correct: opts.indexOf(x) });
  const correct = opts.indexOf(x); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  feedback(root, { ok, answer: `${x.p === 'n' && x.g ? x.g + ' ' : ''}${x.l} — ${gloss(D, x, G())}`, extra: h('p', { class: 'tr' }, L1(s)) });
  await nextBtn(root);
  return [{ key: 'l:' + x.id, y: ok ? 1 : 0, act: 'meaning', sentenceId: s.id }];
}

/** Gap fill with choices (same grammatical form). */
export async function cloze(ctx, task) {
  const { D, root } = ctx; const x = D.L.get(task.lemma); const s = task.sentence;
  const wi = wordIndex(s, x.id); const tk = wordTok(s, wi); const ans = surf(s, tk);
  head(root, 'tCloze', t('clozeQ'));
  const card = h('div', { class: 'card' }, sentenceEl(D, s, { gap: wi, sid: s.id }), h('p', { class: 'tr' }, L1(s)));
  root.append(card);
  const tag = tk[3];
  const ds = similar(D, x, 3, { tag: x.f && x.f[tag] ? tag : null, sameGender: x.p === 'n' ? null : null });
  const lower = (w) => (wi === 0 ? capFirst(w) : w);
  const opts = shuffle([ans, ...ds.map((y) => lower((y.f && y.f[tag]) || y.l))].filter((v, i, a) => a.indexOf(v) === i));
  const { i, box } = await choices(root, opts, { lang: 'sv', correct: opts.indexOf(ans) });
  const correct = opts.indexOf(ans); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  card.replaceChildren(h('div', { class: 'row' }, sentenceEl(D, s, { mark: wi, sid: s.id }), speakBtn(s.sv, skey(s))), h('p', { class: 'tr' }, L1(s)));
  say(s.sv, skey(s));
  feedback(root, { ok, answer: `${ans} — ${gloss(D, x, G())}` });
  await nextBtn(root);
  return [{ key: 'l:' + x.id, y: ok ? 1 : 0, act: 'cloze', sentenceId: s.id }];
}

/** Gap fill by typing (recall in context); hint = translation of the word, then first letter. */
export async function clozeType(ctx, task) {
  const { D, root } = ctx; const x = D.L.get(task.lemma); const s = task.sentence;
  const wi = wordIndex(s, x.id); const tk = wordTok(s, wi); const ans = surf(s, tk);
  head(root, 'tClozeType', t('clozeTypeQ'));
  const inp = textInput({ placeholder: '…' }); inp.classList.add('inline');
  const card = h('div', { class: 'card' }, sentenceEl(D, s, { gap: wi, gapEl: inp, sid: s.id }), h('p', { class: 'tr' }, L1(s)),
    h('p', { class: 'hint' }, `(${gloss(D, x, G())})`));
  root.append(card, swedishKeys(inp)); testAnswer(root, ans);
  inp.focus();
  let tries = 0; let hinted = false; let synSeen = false;
  const btns = h('div', { class: 'row end' });
  const res = await new Promise((done) => {
    const go = () => {
      const r = checkWord(D, inp.value, ans);
      if (r.ok || tries >= 1) return done(r);
      const syn = !synSeen && synonymOf(D, inp.value, x, G());
      if (syn) {                      // right meaning, another word: no penalty, one more go
        synSeen = true; card.querySelector('.hint').textContent = t('synonym', { w: syn.l, a: ans[0], n: ans.length }); inp.select(); return;
      }
      tries++; hinted = true; sfx.soft();
      card.querySelector('.hint').textContent = `(${gloss(D, x, G())}) — ${ans[0]}…  ${r.notes.join(' ')}`;
      inp.select();
    };
    btns.append(h('button', { class: 'btn', onclick: () => done({ y: 0, ok: false, notes: [] }) }, t('iDontKnow')), h('button', { class: 'btn primary', onclick: go }, t('check')));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    root.append(btns);
  });
  btns.remove();
  inp.disabled = true; res.ok ? sfx.correct() : sfx.soft();
  say(s.sv, skey(s));
  feedback(root, { ok: res.ok, partial: !res.ok && res.y > 0, answer: s.sv, notes: res.notes });
  await nextBtn(root);
  return [{ key: 'l:' + x.id, y: res.ok ? (hinted ? 0.7 : 1) : res.y * 0.5, act: 'clozeType', sentenceId: s.id, hinted }];
}

/** Recall: L1 → Swedish word (nouns with en/ett). */
export async function recall(ctx, task) {
  const { D, root } = ctx; const x = D.L.get(task.lemma); const s = task.sentence;
  const noun = x.p === 'n' && x.g && x.f && x.f.pl !== undefined;
  head(root, 'tRecall', t('recallQ'), noun ? t('recallNoun') : null);
  const note = h('p', { class: 'hint', role: 'status' }); let synSeen = false;
  const inp = textInput({ placeholder: noun ? 'en … / ett …' : '…' });
  root.append(h('div', { class: 'card center' }, h('div', { class: 'big' }, gloss(D, x, G())),
    s ? h('p', { class: 'muted' }, L1(s)) : null), h('div', { class: 'row' }, inp), swedishKeys(inp), note);
  inp.focus();
  const target = noun ? `${x.g} ${x.l}` : x.l; testAnswer(root, target);
  const btns = h('div', { class: 'row end' });
  const res = await new Promise((done) => {
    const go = () => {
      const r = checkWord(D, inp.value, target, { article: noun }); const syn = !r.ok && !synSeen && synonymOf(D, inp.value, x, G());
      if (!syn) return done(r);
      synSeen = true; note.textContent = t('synonym', { w: syn.l, a: x.l[0], n: x.l.length }); inp.select();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    btns.append(h('button', { class: 'btn', onclick: () => done({ y: 0, ok: false, notes: [] }) }, t('iDontKnow')), h('button', { class: 'btn primary', onclick: go }, t('check')));
    root.append(btns);
  });
  btns.remove();
  inp.disabled = true; res.ok ? sfx.correct() : sfx.soft();
  say(x.l, { f: 'w', id: x.id });
  const wi = s ? wordIndex(s, x.id) : -1;
  feedback(root, { ok: res.ok, partial: !res.ok && res.y > 0, answer: `${target}  (${formLine(x)})`, notes: res.notes,
    extra: s ? h('div', { class: 'row' }, sentenceEl(D, s, { mark: wi, sid: s.id }), speakBtn(s.sv, skey(s))) : null });
  await nextBtn(root);
  const out = [{ key: 'l:' + x.id, y: res.y, act: 'recall', sentenceId: s?.id }];
  if (noun) out.push({ key: 'g:gender', y: words(inp.value)[0] === x.g ? 1 : 0, act: 'form', primary: false });
  return out;
}

const PARTICLES = ['på', 'om', 'med', 'upp', 'ut', 'av', 'till', 'efter', 'ihåg', 'igen', 'in', 'fram', 'över', 'bort', 'emot', 'sönder', 'tillbaka', 'åt', 'för', 'hand', 'reda', 'tag', 'koll', 'råd', 'tid'];
/** Chunks / collocations: fill in the missing part, or choose the meaning. */
export async function chunk(ctx, task) {
  const { D, root } = ctx; const c = D.C.get(task.chunk); const s = task.sentence;
  const parts = c.c.split(' ').filter((p) => p !== 'ngn' && p !== 'ngt');
  // which word of the example sentence realises the chunk's last "small" word?
  const small = [...parts].reverse().find((p) => PARTICLES.includes(p) || p.length <= 4) || parts[parts.length - 1];
  const W = s.tk.filter((tk) => tk[4] !== 'p');
  const wi = W.findIndex((tk) => surf(s, tk).toLowerCase() === small);
  if (task.mode === 'meaning' || wi < 0) {
    head(root, 'tChunk', t('chunkMeaningQ'));
    root.append(h('div', { class: 'card center' }, h('div', { class: 'big', lang: 'sv' }, c.c), sentenceEl(D, s, { sid: s.id })));
    autoplay(s, skey(s));
    const others = shuffle(D.chunks.filter((o) => o.id !== c.id)).slice(0, 3);
    const opts = shuffle([c, ...others]);
    const { i, box } = await choices(root, opts.map((o) => L1(o)), { correct: opts.indexOf(c) });
    const correct = opts.indexOf(c); const ok = i === correct;
    markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
    feedback(root, { ok, answer: `${c.c} — ${L1(c)}`, extra: h('p', { class: 'tr' }, L1(s)) });
    await nextBtn(root);
    return [{ key: 'c:' + c.id, y: ok ? 1 : 0, act: 'chunk', sentenceId: s.id }];
  }
  head(root, 'tChunk', t('chunkQ'), `${L1(c)}`);
  const card = h('div', { class: 'card' }, sentenceEl(D, s, { gap: wi, sid: s.id }), h('p', { class: 'tr' }, L1(s)));
  root.append(card);
  const ans = surf(s, W[wi]).toLowerCase();
  const opts = shuffle([ans, ...shuffle(PARTICLES.filter((p) => p !== ans && p.length <= 6)).slice(0, 3)]);
  const { i, box } = await choices(root, opts, { lang: 'sv', correct: opts.indexOf(ans) });
  const correct = opts.indexOf(ans); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  card.replaceChildren(h('div', { class: 'row' }, sentenceEl(D, s, { sid: s.id }), speakBtn(s.sv, skey(s))), h('p', { class: 'tr' }, L1(s)));
  say(s.sv, skey(s));
  feedback(root, { ok, answer: `${c.c} — ${L1(c)}` });
  await nextBtn(root);
  return [{ key: 'c:' + c.id, y: ok ? 1 : 0, act: 'chunk', sentenceId: s.id }, { key: 'g:particle', y: ok ? 1 : 0, act: 'chunk', primary: false }];
}
