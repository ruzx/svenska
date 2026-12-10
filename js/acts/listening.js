// Listening: comprehension, dictation, shadowing with recording, minimal pairs / word accent / sj–tj.
import { h, testAnswer, sentenceEl, choices, markChoices, feedback, nextBtn, textInput, swedishKeys, speakBtn, slowBtn, shuffle, L1, pickRandom } from '../core/ui.js';
import { checkSentence } from '../core/check.js';
import { say, sfx, recorder, playBlob } from '../core/audio.js';
import { t } from '../i18n.js';
import { head, skey } from './common.js';
import { diffView } from './grammar.js';

/** Hear a sentence, choose its meaning. */
export async function listen(ctx, task) {
  const { D, root } = ctx; const s = task.sentence;
  head(root, 'tListen', t('listenQ'));
  root.append(h('div', { class: 'card center' }, h('div', { class: 'row center' }, speakBtn(s.sv, skey(s), '▶ ' + t('listen')), slowBtn(s.sv, skey(s)))));
  setTimeout(() => say(s.sv, skey(s)), 300);
  const others = shuffle(D.sentences.filter((o) => o.id !== s.id && Math.abs(o.words - s.words) <= 3 && o.lv === s.lv)).slice(0, 2);
  const opts = shuffle([s, ...others]);
  const { i, box } = await choices(root, opts.map((o) => L1(o)), { correct: opts.indexOf(s) });
  const correct = opts.indexOf(s); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  feedback(root, { ok, extra: h('div', { class: 'row' }, sentenceEl(D, s, { sid: s.id }), speakBtn(s.sv, skey(s))) });
  await nextBtn(root);
  const out = [{ key: 'g:listening', y: ok ? 1 : 0, act: 'listen', sentenceId: s.id }];
  for (const l of s.lemmas) out.push({ key: 'l:' + l, y: ok ? 1 : 0.4, act: 'listen', primary: false });
  return out;
}

/** Dictation: write what you hear. */
export async function dictation(ctx, task) {
  const { D, root } = ctx; const s = task.sentence;
  head(root, 'tDictation', t('dictationQ'));
  const inp = textInput({ multiline: true }); inp.rows = 2;
  root.append(h('div', { class: 'card center' }, h('div', { class: 'row center' }, speakBtn(s.sv, skey(s), '▶ ' + t('listen')), slowBtn(s.sv, skey(s)))), inp, swedishKeys(inp));
  setTimeout(() => say(s.sv, skey(s)), 300); inp.focus(); testAnswer(root, s.sv);
  const btns = h('div', { class: 'row end' });
  const val = await new Promise((done) => {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(inp.value); } });
    btns.append(h('button', { class: 'btn', onclick: () => done('') }, t('skip')), h('button', { class: 'btn primary', onclick: () => done(inp.value) }, t('check')));
    root.append(btns);
  });
  btns.remove(); inp.disabled = true;
  const r = checkSentence(D, val, s.sv);
  r.ok ? sfx.correct() : sfx.soft();
  feedback(root, { ok: r.ok, partial: !r.ok && r.y > 0, answer: s.sv, notes: r.notes.slice(0, 3), extra: h('div', {}, diffView(r.ops), h('p', { class: 'tr' }, L1(s))) });
  await nextBtn(root);
  return [{ key: 'g:listening', y: r.y, act: 'dictation', sentenceId: s.id },
    ...s.lemmas.map((l) => ({ key: 'l:' + l, y: r.y >= 0.5 ? 1 : 0.5, act: 'dictation', primary: false }))];
}

/** Shadowing: listen, say it together with the voice, record yourself, compare, rate. */
export async function shadow(ctx, task) {
  const { D, root } = ctx; const s = task.sentence;
  head(root, 'tShadow', t('shadowQ'));
  root.append(h('div', { class: 'card' }, h('div', { class: 'row' }, sentenceEl(D, s, { sid: s.id })), h('p', { class: 'tr' }, L1(s)),
    h('div', { class: 'row center' }, speakBtn(s.sv, skey(s), '▶ ' + t('playVoice')), slowBtn(s.sv, skey(s)))));
  setTimeout(() => say(s.sv, skey(s)), 300);
  const area = h('div', { class: 'row center rec' }); root.append(area);
  let blob = null; let rec = null;
  const recBtn = h('button', { class: 'btn rec' }, '● ' + t('record'));
  const meBtn = h('button', { class: 'btn', disabled: true, onclick: () => blob && playBlob(blob) }, '▶ ' + t('playMe'));
  recBtn.onclick = async () => {
    if (rec) { blob = await rec.stop(); rec = null; recBtn.textContent = '● ' + t('record'); recBtn.classList.remove('on'); meBtn.disabled = false; playBlob(blob); return; }
    rec = await recorder();
    if (!rec) { area.replaceChildren(h('p', { class: 'muted' }, t('noMic'))); return; }
    rec.start(); recBtn.textContent = '■ ' + t('stop'); recBtn.classList.add('on');
  };
  area.append(recBtn, meBtn);
  root.append(h('p', { class: 'muted center' }, t('selfRate')));
  const { i } = await choices(root, [t('rateEasy'), t('rateOk'), t('rateHard')]);
  if (rec) rec.cancel();
  const y = [1, 0.75, 0.4][i];
  return [{ key: 'g:speaking', y, act: 'shadow', sentenceId: s.id }, ...s.lemmas.map((l) => ({ key: 'l:' + l, y: 1, act: 'shadow', primary: false }))];
}

/** Minimal pairs (vowel length / quality), word accent 1 vs 2, sj vs tj. */
export async function pairs(ctx, task) {
  const { D, root } = ctx; const S = D.sounds; const slug = (w) => w.toLowerCase().replace(/å/g, 'aa').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/é/g, 'e').replace(/[^a-z0-9]+/g, '_');
  const ru = document.documentElement.lang === 'ru';
  if (task.mode === 'pair') {
    const p = task.pair; const which = Math.random() < 0.5 ? 0 : 1; const w = which ? p.b : p.a;
    head(root, 'tPairs', t('pairQ'), p.kind === 'length' ? 'long ↔ short vowel' : 'vowel quality');
    const play = () => say(w, { f: 'p', id: slug(w) });
    root.append(h('div', { class: 'card center' }, h('button', { class: 'speak', onclick: play }, '▶ ' + t('listen'))));
    setTimeout(play, 300);
    const labels = [p.a, p.b].map((x, k) => h('span', {}, h('b', { lang: 'sv' }, x), h('small', {}, ' — ' + (ru ? p.ru[k] : p.en[k]))));
    const { i, box } = await choices(root, labels, { correct: which });
    const ok = i === which; markChoices(box, i, which); ok ? sfx.correct() : sfx.soft();
    feedback(root, { ok, extra: h('div', { class: 'row center' },
      h('button', { class: 'chip', onclick: () => say(p.a, { f: 'p', id: slug(p.a) }) }, '🔊 ' + p.a),
      h('button', { class: 'chip', onclick: () => say(p.b, { f: 'p', id: slug(p.b) }) }, '🔊 ' + p.b)) });
    await nextBtn(root);
    return [{ key: 'p:' + p.kind, y: ok ? 1 : 0, act: 'pairs' }];
  }
  const kind = task.mode; const items = S.sorts.filter((x) => x.kind === kind);
  const it = task.sort || pickRandom(items);
  head(root, 'tPairs', t(kind === 'accent' ? 'accentQ' : 'sjtjQ'));
  const play = () => say(it.w, { f: 'p', id: slug(it.w) });
  root.append(h('div', { class: 'card center' }, h('button', { class: 'speak', onclick: play }, '▶ ' + t('listen'))));
  setTimeout(play, 300);
  const answers = kind === 'accent' ? ['1', '2'] : ['sj', 'tj'];
  const labels = kind === 'accent' ? [t('accent1'), t('accent2')] : ['sj  (sjö, sju, stjärna)', 'tj  (tjugo, kjol, kär)'];
  const { i, box } = await choices(root, labels, { correct: answers.indexOf(it.ans) });
  const correct = answers.indexOf(it.ans); const ok = i === correct;
  markChoices(box, i, correct); ok ? sfx.correct() : sfx.soft();
  const same = items.filter((x) => x.ans === it.ans && x.w !== it.w).slice(0, 4);
  feedback(root, { ok, answer: `${it.w} — ${ru ? it.ru : it.en}`, extra: h('div', { class: 'row wrap' },
    same.map((x) => h('button', { class: 'chip', lang: 'sv', onclick: () => say(x.w, { f: 'p', id: slug(x.w) }) }, '🔊 ' + x.w))) });
  await nextBtn(root);
  return [{ key: 'p:' + kind, y: ok ? 1 : 0, act: 'pairs' }];
}
