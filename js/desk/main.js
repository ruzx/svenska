// Desktop page "Type what you hear": menu, site-line rounds, video + subtitle sessions.
import { loadData } from '../core/data.js';
import { setManifest, unlock, say, stop as stopAudio } from '../core/audio.js';
import { model, record, addTime } from '../core/model.js';
import { h, closePopup, wordPopup } from '../core/ui.js';
import { applyI18n } from '../i18n.js';
import { registerSW } from '../pwa.js';
import { tr } from './strings.js';
import { createGame } from './engine.js';
import { renderResult } from './result.js';
import { parseSubs, autoSkips, wordCount } from './srt.js';
import { pickSentences, textLines, textChoices, lemmaFor } from './corpus.js';
import { noVideo, localVideo, youTube, ytId } from './video.js';
import * as S from './store.js';

registerSW(); applyI18n();
const app = document.getElementById('app'); const bar = document.getElementById('bar');
let D = null; let cancelCur = null; let session = null;
const menuState = () => ({ tab: 'site', variant: 'listen', src: 'mix', textId: '', n: 20, ...S_get('desk.menu', {}) });
function S_get(k, d) { try { const v = localStorage.getItem('sv:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }
const S_set = (k, v) => { try { localStorage.setItem('sv:' + k, JSON.stringify(v)); } catch { /* */ } };

// ---------- toasts, modal ----------
const toasts = h('div', { class: 'dk-toasts' }); document.body.append(toasts);
function toast(text, cls) { const e = h('div', { class: 'dk-toast ' + (cls || '') }, text); toasts.append(e); setTimeout(() => e.classList.add('out'), 1900); setTimeout(() => e.remove(), 2400); }
const modal = h('div', { class: 'dk-modal', hidden: true }); document.body.append(modal);
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) { modal.hidden = true; session?.refocus?.(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) { modal.hidden = true; e.stopPropagation(); session?.refocus?.(); } }, true);
function copy(text, cb) {
  const fb = () => { const ta = h('textarea', { style: 'position:fixed;top:0;opacity:.01' }); ta.value = text; document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* */ } ta.remove(); cb(ok); };
  try { navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).then(() => cb(true), fb) : fb(); } catch { fb(); }
}
function openBank() {
  const b = S.bank(); const rows = (kind) => b.filter((x) => x.kind === kind).map((x) => h('div', { class: 'dk-brow' },
    h('div', {}, h('b', {}, x.text), x.n > 1 ? h('span', { class: 'n' }, ' ×' + x.n) : null, x.kind === 'word' && x.ctx ? h('small', {}, x.ctx) : null, x.why ? h('em', {}, x.why) : null),
    h('button', { class: 'icon', title: 'delete', onclick: (e) => { e.stopPropagation(); S.bankRemove(x.kind, x.text); openBank(); refreshHud(); } }, '✕')));
  const w = rows('word'), l = rows('line'), bd = rows('bad');
  const show = (txt) => { const ta = h('textarea', { class: 'dk-ta', readonly: true }); ta.value = txt; modal.replaceChildren(h('div', { class: 'dk-mbox' }, h('h3', {}, tr('bank')), ta, h('button', { class: 'btn', 'data-close': 1 }, tr('close')))); ta.focus(); ta.select(); };
  const doCopy = (fmt) => { const txt = S.bankText(fmt, tr('bankPrompt')); copy(txt, (ok) => { toast(ok ? '📋 ' + tr('copied') : tr('copyFail')); if (!ok) show(txt); }); };
  modal.replaceChildren(h('div', { class: 'dk-mbox' },
    h('h3', {}, '📒 ' + tr('bank'), h('span', { class: 'n' }, ' ' + b.length)),
    h('div', { class: 'row' }, h('button', { class: 'btn primary small', onclick: () => doCopy('chat') }, '📋 ' + tr('copyChat')), h('button', { class: 'btn small', onclick: () => doCopy('tsv') }, tr('copyTsv')),
      h('button', { class: 'btn small danger', onclick: function () { if (!this.dataset.arm) { this.dataset.arm = 1; this.textContent = tr('sure'); return; } S.bankClear(); openBank(); refreshHud(); } }, '🗑 ' + tr('clear')),
      h('button', { class: 'btn small', 'data-close': 1 }, '✕ ' + tr('close'))),
    h('p', { class: 'muted small' }, tr('bankHint')),
    w.length ? [h('h4', {}, `${tr('words')} (${w.length})`), ...w] : h('p', { class: 'muted' }, tr('bankEmpty')),
    l.length ? [h('h4', {}, `${tr('sentences')} (${l.length})`), ...l] : null, bd.length ? [h('h4', {}, `${tr('badLines')} (${bd.length})`), ...bd] : null));
  modal.hidden = false;
}

// ---------- HUD (level / streak / today / bank) ----------
const hud = { lv: h('b', {}, 'LV 1'), xp: h('i', {}), streak: h('span', {}), day: h('span', {}), bank: h('button', { class: 'chip', onclick: openBank }, '📒 0') };
const hudEl = h('div', { class: 'dk-statbar' }, h('span', { class: 'lv' }, hud.lv, h('span', { class: 'bar' }, hud.xp)), hud.streak, hud.day, hud.bank);
function refreshHud() {
  const s = S.stats(); const li = S.lvl(s.xp);
  hud.lv.textContent = 'LV ' + li.L; hud.xp.style.width = (100 * li.cur / li.need) + '%';
  hud.streak.textContent = '🔥 ' + s.streak; hud.day.textContent = tr('scenesToday', { n: s.n, g: S.DAILY }); hud.bank.textContent = '📒 ' + S.bank().length;
}

// ---------- rewards + learner model ----------
function reward(res, ref) {
  const st = S.stats(); const lvB = S.lvl(st.xp).L;
  const r = { xp: Math.round(res.pts * 0.3) + (res.skipped ? 1 : 3), newLevel: res.newLevel };
  st.n++; st.scenes++; if (!res.skipped) st.words += res.n;
  if (res.stars >= 2) st.streak++; else if (!res.skipped) st.streak = 0;
  let bonus = false; if (st.streak && st.streak % 5 === 0 && res.stars >= 2) { r.xp += 10; bonus = true; }
  const goal = st.n === S.DAILY; if (goal) r.xp += 60;
  st.best = Math.max(st.best, st.streak); st.xp += r.xp; S.saveStats(st);
  const lvA = S.lvl(st.xp).L; r.streak = st.streak;
  if (!res.skipped) {
    res.trouble.forEach((x) => S.bankAdd({ kind: 'word', text: x.w, ctx: res.text, why: x.why, ref }));
    if (res.stars <= 1 && res.n >= 4) S.bankAdd({ kind: 'line', text: res.text, why: 'hard line', ref });
  }
  let q = 0; const later = (f) => setTimeout(f, 300 + 700 * q++);
  if (bonus) later(() => toast('🔥 ' + tr('streakBonus', { n: st.streak })));
  if (goal) later(() => toast('🎯 ' + tr('dailyGoal')));
  if (lvA > lvB) later(() => toast('⬆ ' + tr('levelUp', { n: lvA })));
  if (res.trouble.length && !res.skipped) later(() => toast('📒 ' + tr('troubleSaved', { n: res.trouble.length })));
  refreshHud(); return r;
}
function recordModel(res, line, variant) {
  if (res.skipped || !D) return;
  const act = variant === 'translate' ? 'translate' : 'dictation'; const bad = new Set(); const typed = new Set();
  for (const x of res.trouble) { const l = lemmaFor(D, line, { t: x.w, pos: x.pos }); if (l) bad.add(l); }
  for (const tk of res.toks) if (tk.w && tk.mode !== 'given') { const l = lemmaFor(D, line, tk); if (l && !bad.has(l)) typed.add(l); }
  for (const l of bad) record(D, 'l:' + l, 0, { act, sentenceId: line.sid, hinted: true });
  for (const l of typed) record(D, 'l:' + l, 1, { act, sentenceId: line.sid, primary: false });
  addTime(Math.min(120, Math.round(res.t) + 3));
}

// ---------- one line: game -> result -> action ----------
/** spec: {text,key,level,variant,prompt,meaning,replay(slow),est(slow),lemmaOf,popupSid,ref,autoplay,after(res),onBadLine(),delay,autoShadow} -> 'next' | 'again' | 'quit' | 'jump' */
function runLine(stage, spec) {
  return new Promise((resolve) => {
    let game = null, view = null;
    const end = (v) => { game?.destroy(); view?.destroy(); game = view = null; cancelCur = null; closePopup(); stopAudio(); resolve(v); };
    cancelCur = end;
    const bad = () => { S.bankAdd({ kind: 'bad', text: spec.text, why: 'bad line', ref: spec.ref }); spec.onBadLine?.(); toast('⚑ ' + tr('badFlag')); refreshHud(); end('next'); };
    game = createGame(stage, {
      text: spec.text, key: spec.key, level: spec.level, variant: spec.variant, prompt: spec.prompt, meaning: spec.meaning, toast,
      replay: spec.replay, onBad: bad, onSave: () => { S.bankAdd({ kind: 'line', text: spec.text, why: 'saved', ref: spec.ref }); refreshHud(); },
      onFinish: (res) => {
        game.destroy(); game = null;
        const r = reward(res, spec.ref); spec.after?.(res, r);
        view = renderResult(stage, res, {
          reward: r, streak: r.streak, extra: spec.prompt ? h('div', { class: 'dk-rtrans' }, spec.prompt) : null, replay: spec.replay, est: spec.est, lemmaOf: spec.lemmaOf, toast, openBank, onBad: bad, ref: spec.ref, delay: spec.delay, autoShadow: spec.autoShadow,
          popup: (anchor, lid, surface) => wordPopup(D, anchor, lid, { sid: spec.sid, surface }), onBankChange: refreshHud, done: (act) => end(act),
        });
      },
    });
    session && (session.refocus = () => game?.focus());
    if (spec.autoplay) setTimeout(() => game?.replay(false), 250);
  });
}

// ---------- menu ----------
function showMenu() {
  session = null; cancelCur = null; stopAudio(); bar.style.width = '0'; document.title = 'Svenska — ' + tr('title');
  const m = menuState(); const cfg = S.cfg();
  const save = (p) => S_set('desk.menu', { ...menuState(), ...p });
  const radio = (name, val, label, hint, checked, onchange) => h('label', { class: 'dk-opt' }, h('input', { type: 'radio', name, value: val, checked: checked || null, onchange }), h('span', {}, h('b', {}, label), hint ? h('small', {}, hint) : null));
  const tabs = h('div', { class: 'dk-tabs' }, ['site', 'video'].map((k) => h('button', { type: 'button', class: 'dk-tab' + (m.tab === k ? ' on' : ''), onclick: () => { save({ tab: k }); showMenu(); } }, tr(k === 'site' ? 'tabSite' : 'tabVideo'))));
  let body;
  if (m.tab === 'site') {
    const texts = textChoices(D); const sel = h('select', { class: 'dk-sel', disabled: m.src !== 'text' || null, onchange: (e) => save({ textId: e.target.value }) }, texts.map((x) => h('option', { value: x.id, selected: (m.textId || texts[0]?.id) === x.id || null }, x.title)));
    body = h('div', { class: 'card' },
      h('h3', {}, tr('variant')),
      radio('v', 'listen', tr('vListen'), tr('vListenH'), m.variant === 'listen', () => save({ variant: 'listen' })),
      radio('v', 'translate', tr('vTrans'), tr('vTransH'), m.variant === 'translate', () => save({ variant: 'translate' })),
      h('h3', {}, tr('source')),
      radio('s', 'mix', tr('srcMix'), '', m.src === 'mix', () => { save({ src: 'mix' }); sel.disabled = true; }),
      radio('s', 'text', tr('srcText'), '', m.src === 'text', () => { save({ src: 'text', textId: sel.value }); sel.disabled = false; }), h('div', { class: 'dk-indent' }, sel),
      h('label', { class: 'dk-row' }, tr('nLines') + ' ', h('input', { type: 'number', min: 5, max: 60, value: m.n, class: 'dk-num', onchange: (e) => save({ n: Math.max(5, Math.min(60, +e.target.value || 20)) }) })),
      h('div', { class: 'row end' }, h('button', { id: 'dk-start', class: 'btn primary', onclick: () => { const q = menuState(); runCorpus({ ...q, textId: q.src === 'text' ? (q.textId || texts[0]?.id) : '' }); } }, tr('start') + ' ▶')));
  } else body = videoSetup();
  const opts = h('details', { class: 'dk-details' }, h('summary', {}, tr('options')),
    ...[['phys', 'optPhys'], ['sound', 'optSound'], ['auto', 'optAuto']].map(([k, l]) => h('label', { class: 'dk-row' }, h('input', { type: 'checkbox', checked: cfg[k] || null, onchange: (e) => S.saveCfg({ [k]: e.target.checked }) }), ' ' + tr(l))));
  app.replaceChildren(h('h2', {}, '⌨ ' + tr('title')), h('p', { class: 'muted' }, tr('sub')), hudEl, tabs, body, opts); refreshHud();
}

// ---------- site-line rounds ----------
async function runCorpus(o) {
  const variant = o.variant; const lines = o.src === 'text' ? textLines(D, o.textId, o.n) : pickSentences(D, { n: o.n, variant });
  if (!lines.length) { toast(tr('noLines')); return; }
  const stage = h('div', { class: 'dk-stage' }); app.replaceChildren(hudEl, stage); refreshHud();
  const results = []; let quit = false; session = { kind: 'corpus', quit: () => { quit = true; cancelCur?.('quit'); } };
  for (let i = 0; i < lines.length && !quit;) {
    const line = lines[i]; bar.style.width = Math.round(100 * i / lines.length) + '%';
    const key = S.hash(variant + '|' + line.text); const trans = variant === 'translate';
    const act = await runLine(stage, {
      text: line.text, key, level: S.lineInfo(key)?.lv ?? (trans ? -1 : 0), variant, prompt: line.trans, meaning: trans ? '' : line.trans,
      replay: (slow) => { say(line.text, line.audio, { rate: slow ? 0.7 : 1 }).catch(() => {}); },
      lemmaOf: (tok) => lemmaFor(D, line, tok), sid: line.sid, ref: line.id, autoplay: !trans, autoShadow: trans, delay: trans ? 4200 : undefined,
      after: (res) => { results.push({ line, res }); if (!res.skipped) S.setLine(key, res.newLevel, res.stars); recordModel(res, line, variant); },
    });
    if (act === 'quit') break;
    if (act === 'next') { if (line.kind === 't') S.setTextPos(line.textId, line.idx + 1); i++; }
  }
  bar.style.width = '100%'; showSummary(results, () => runCorpus(o));
}
function showSummary(results, again) {
  session = null; stopAudio(); closePopup();
  const done = results.filter((x) => !x.res.skipped); const stars = done.reduce((s, x) => s + x.res.stars, 0);
  const trouble = [...new Set(results.flatMap((x) => x.res.trouble.map((y) => y.w.toLowerCase())))];
  app.replaceChildren(hudEl, h('div', { class: 'card center dk-summary' }, h('h2', {}, '🎬 ' + tr('summary')),
    h('p', {}, tr('sumLines', { n: results.length }) + ' · ' + tr('sumStars', { n: stars })),
    h('h4', {}, tr('sumTrouble')), trouble.length ? h('p', { class: 'dk-trouble' }, trouble.map((w) => h('span', { class: 'chip' }, w))) : h('p', { class: 'muted' }, tr('noTrouble')),
    h('div', { class: 'row center' }, again ? h('button', { class: 'btn primary', onclick: again }, tr('another')) : null, h('button', { class: 'btn', onclick: showMenu }, tr('toMenu')), h('a', { class: 'btn', href: './' }, tr('home')))));
  refreshHud();
}

// ---------- video setup ----------
function videoSetup() {
  const ytIn = h('input', { type: 'text', class: 'dk-text', placeholder: tr('ytPh'), id: 'dk-yt-url' });
  const vidIn = h('input', { type: 'file', accept: 'video/*,audio/*', id: 'dk-vid-file' });
  const subIn = h('input', { type: 'file', accept: '.srt,.vtt,.txt,text/*', id: 'dk-sub-file' });
  const paste = h('textarea', { class: 'dk-ta', rows: 5, id: 'dk-sub-text', placeholder: '1\n00:00:01,000 --> 00:00:03,000\nHej, hur mår du?' });
  const err = h('p', { class: 'err', id: 'dk-vid-err' });
  const cmd = 'yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs sv --convert-subs srt URL';
  const go = async () => {
    err.textContent = '';
    let text = paste.value; if (subIn.files[0]) text = await subIn.files[0].text();
    if (!text.trim()) { err.textContent = tr('subNeeded'); return; }
    const cues = parseSubs(text); if (!cues.length) { err.textContent = tr('noCues'); return; }
    const yurl = ytIn.value.trim(); let yid = null; if (yurl) { yid = ytId(yurl); if (!yid) { err.textContent = tr('ytBad'); return; } }
    runVideo({ cues, file: vidIn.files[0] || null, yid, title: yid ? 'youtube:' + yid : vidIn.files[0]?.name || subIn.files[0]?.name || 'subtitles' });
  };
  return h('div', { class: 'card' }, h('h3', {}, tr('vidTitle')),
    h('label', { class: 'dk-field' }, tr('yt'), ytIn), h('label', { class: 'dk-field' }, tr('localVideo'), vidIn),
    h('label', { class: 'dk-field' }, tr('subFile'), subIn), h('label', { class: 'dk-field' }, tr('subPaste'), paste),
    h('details', { class: 'dk-details', open: true }, h('summary', {}, tr('helpTitle')), h('p', {}, tr('helpBody')), h('pre', { class: 'dk-code' }, cmd), h('p', { class: 'muted small' }, tr('helpNote'))),
    err, h('div', { class: 'row end' }, h('button', { id: 'dk-load', class: 'btn primary', onclick: go }, tr('load') + ' ▶')));
}

// ---------- video session ----------
async function runVideo({ cues, file, yid, title }) {
  const hsh = S.hash(cues.map((c) => c.text).join('\n'));
  const saved = S.loadVideo(hsh) || {};
  const vs = { cues, hash: hsh, title, cur: saved.cur || 0, man: saved.man || {}, lv: saved.lv || {}, st: saved.st || {}, offset: saved.offset || 0,
    rules: { few: true, non: true, long: true, dup: true, ...(saved.rules || {}) }, showText: !!saved.showText, auto: [] };
  const recalc = () => { vs.auto = autoSkips(cues, vs.rules); };
  const skipped = (i) => vs.man[i] ?? vs.auto[i];
  const persist = () => S.saveVideo(hsh, { hash: hsh, title, cur: vs.cur, man: vs.man, lv: vs.lv, st: vs.st, offset: vs.offset, rules: vs.rules, showText: vs.showText });
  recalc(); if (vs.cur >= cues.length) vs.cur = 0;
  const vbox = h('div', { class: 'dk-vbox' }); const notice = h('p', { class: 'muted small dk-notice' }); const stage = h('div', { class: 'dk-stage' });
  let adapter = noVideo(); const fallback = noVideo();
  app.replaceChildren(hudEl, h('p', { class: 'muted' }, tr('loading')));
  try {
    if (yid) { try { adapter = await youTube(vbox, yid); } catch (e) { console.info('YouTube unavailable:', e.message); notice.textContent = tr('ytFail'); } }
    else if (file) adapter = localVideo(vbox, file); else notice.textContent = tr('noVideo');
  } catch (e) { console.warn(e); notice.textContent = tr('noVideo'); adapter = noVideo(); }
  const playCue = (cue, slow) => ((adapter.kind === 'none' || cue.start == null) ? fallback : adapter).play(cue, { offset: vs.offset, rate: slow ? (adapter.kind === 'youtube' ? 0.75 : 0.75) : 1 });
  // cue list
  const rows = []; const list = h('div', { class: 'dk-cues', id: 'dk-cues' }); const count = h('div', { class: 'muted small' });
  const mmss = (t) => (t == null ? '' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
  const doneCue = (i) => vs.st[i] != null;
  function updateRow(i) {
    const r = rows[i]; if (!r) return; const sk = skipped(i);
    r.row.className = 'dk-cue' + (sk ? ' skip' : '') + (i === vs.cur ? ' cur' : '') + (doneCue(i) ? ' done' : '');
    r.cb.checked = !sk;
    r.txt.textContent = vs.showText || doneCue(i) ? cues[i].text : '• '.repeat(Math.min(wordCount(cues[i].text), 12)).trim();
    r.star.textContent = doneCue(i) ? (vs.st[i] < 0 ? '👂' : '★'.repeat(vs.st[i]) || '·') : '';
  }
  function updateAll() { cues.forEach((_, i) => updateRow(i)); count.textContent = tr('cuesOf', { a: cues.filter((_, i) => !skipped(i)).length, b: cues.length }); rows[vs.cur]?.row.scrollIntoView({ block: 'nearest' }); }
  cues.forEach((c, i) => {
    const cb = h('input', { type: 'checkbox', 'aria-label': tr('cueNo', { n: i + 1 }), onchange: (e) => { vs.man[i] = !e.target.checked; persist(); updateRow(i); updateAll(); } });
    const txt = h('span', { class: 'tx' }); const star = h('span', { class: 'st' });
    const row = h('div', { class: 'dk-cue', 'data-i': i }, cb, h('span', { class: 'no' }, i + 1), h('span', { class: 'tm' }, mmss(c.start)), txt, star);
    row.addEventListener('click', (e) => { if (e.target === cb) return; jump(i); });
    rows[i] = { row, cb, txt, star }; list.append(row);
  });
  function jump(i) { if (i < 0 || i >= cues.length) return; vs.cur = i; persist(); updateAll(); cancelCur?.('jump'); }
  const nextIncluded = (from, dir = 1) => { for (let i = from; i >= 0 && i < cues.length; i += dir) if (!skipped(i)) return i; return -1; };
  const stepBtn = (dir) => () => { const i = nextIncluded(vs.cur + dir, dir); if (i >= 0) jump(i); };
  const rule = (k, l) => h('label', { class: 'dk-row' }, h('input', { type: 'checkbox', checked: vs.rules[k] || null, onchange: (e) => { vs.rules[k] = e.target.checked; recalc(); persist(); updateAll(); } }), ' ' + tr(l));
  const offLbl = h('b', {}, ''); const showOff = () => { offLbl.textContent = (vs.offset >= 0 ? '+' : '') + vs.offset.toFixed(1) + ' s'; };
  const nudge = (d) => () => { vs.offset = Math.round((vs.offset + d) * 10) / 10; showOff(); persist(); };
  showOff();
  const impIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (d.hash !== hsh) { toast(tr('importBad')); return; }
      Object.assign(vs, { cur: d.cur || 0, man: d.man || {}, lv: d.lv || {}, st: d.st || {}, offset: d.offset || 0, rules: { ...vs.rules, ...(d.rules || {}) } }); recalc(); showOff(); persist(); updateAll(); toast(tr('imported')); cancelCur?.('jump');
    } catch { toast(tr('importBad')); }
  } });
  const exportJson = () => { persist(); const blob = new Blob([JSON.stringify(S.loadVideo(hsh), null, 1)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: `svenska-video-${hsh}.json` }); document.body.append(a); a.click(); a.remove(); };
  const side = h('aside', { class: 'dk-vside' }, h('h3', {}, tr('cues')), count,
    h('label', { class: 'dk-row' }, h('input', { type: 'checkbox', id: 'dk-showtext', checked: vs.showText || null, onchange: (e) => { vs.showText = e.target.checked; persist(); updateAll(); } }), ' ' + tr('showText')),
    h('details', { class: 'dk-details' }, h('summary', {}, tr('rules')), rule('few', 'rFew'), rule('non', 'rNon'), rule('long', 'rLong'), rule('dup', 'rDup')),
    h('div', { class: 'dk-row', title: tr('offsetH') }, tr('offset') + ' ', h('button', { class: 'btn small', id: 'dk-off-minus', onclick: nudge(-0.1) }, '−0.1'), offLbl, h('button', { class: 'btn small', id: 'dk-off-plus', onclick: nudge(0.1) }, '+0.1')),
    h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: stepBtn(-1), title: tr('prev') }, '◀'), h('button', { class: 'btn small', onclick: stepBtn(1), title: tr('nextLine') }, '▶'),
      h('button', { class: 'btn small', onclick: exportJson }, '⭳ ' + tr('export')), h('button', { class: 'btn small', onclick: () => impIn.click() }, '⭱ ' + tr('import')), impIn),
    list);
  const exitBtn = h('button', { class: 'btn small', onclick: () => { session.quit(); showMenu(); } }, '← ' + tr('changeVideo'));
  app.replaceChildren(hudEl, h('div', { class: 'dk-vid' }, h('div', { class: 'dk-vmain' }, vbox, notice, exitBtn, stage), side)); updateAll(); refreshHud();
  let quit = false; session = { kind: 'video', quit: () => { quit = true; cancelCur?.('quit'); adapter.destroy(); } };
  if (saved.cur) toast(tr('resume', { n: vs.cur + 1 }));
  while (!quit) {
    let i = vs.cur; if (skipped(i)) { i = nextIncluded(i); if (i < 0) i = nextIncluded(0); if (i < 0) break; vs.cur = i; updateAll(); }
    const cue = cues[i]; bar.style.width = Math.round(100 * i / cues.length) + '%';
    const key = S.hash('listen|' + cue.text);
    const act = await runLine(stage, {
      text: cue.text, key, level: vs.lv[i] ?? 0, variant: 'listen', prompt: '', meaning: '',
      replay: (slow) => { playCue(cue, slow); }, est: (slow) => (cue.end != null ? Math.max(1, (cue.end - cue.start) / (slow ? 0.75 : 1)) : 3),
      lemmaOf: (tok) => lemmaFor(D, null, tok), ref: `${title}#${i + 1}`, autoplay: true,
      onBadLine: () => { vs.man[i] = true; persist(); updateAll(); },
      after: (res) => { vs.st[i] = res.skipped ? -1 : res.stars; if (!res.skipped) vs.lv[i] = res.newLevel; persist(); updateRow(i); },
    });
    adapter.stop(); fallback.stop();
    if (act === 'quit') return;
    if (act === 'jump') continue;
    if (act === 'next') { const nx = nextIncluded(i + 1); if (nx < 0) { vs.cur = cues.length - 1; persist(); break; } vs.cur = nx; persist(); updateAll(); }
  }
  if (quit) return;
  bar.style.width = '100%'; session = null; adapter.stop();
  stage.replaceChildren(h('div', { class: 'card center' }, h('h3', {}, '🎬 ' + tr('videoDone')),
    h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: () => { vs.cur = 0; vs.st = {}; persist(); updateAll(); runVideo({ cues, file, yid, title }); } }, tr('restart')), h('button', { class: 'btn', onclick: () => { adapter.destroy(); showMenu(); } }, tr('toMenu')))));
}

// ---------- boot ----------
document.getElementById('exit').addEventListener('click', () => { if (session) { session.quit(); if (session?.kind === 'video') showMenu(); } else location.href = './'; });
document.addEventListener('pointerdown', unlock, { once: true });
(async () => {
  app.replaceChildren(h('p', { class: 'muted center' }, tr('loading')));
  D = await loadData(); setManifest(D.has); model();
  showMenu();
})().catch((e) => { console.error(e); app.replaceChildren(h('p', { class: 'err' }, String(e))); });
