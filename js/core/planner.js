// Builds sessions. First session = adaptive placement disguised as a normal mixed session;
// afterwards every session is assembled from due reviews (FSRS), weak points, new words met in i+1
// sentences, a text at ~95–98 % known words, grammar, chunks, listening and production — 4–6+ activity
// types, interleaved, never the same type twice in a row.
import { model, pKnown, predict, save, ACT } from './model.js';
import { getSettings } from './storage.js';

export const DUR = { intro: 15, meaning: 10, cloze: 15, clozeType: 22, recall: 15, form: 14, reorder: 30, translate: 45, listen: 20,
  dictation: 40, shadow: 40, pairs: 10, chunk: 15, read: 200, write: 150 };
const FAMILY = { intro: 'vocab', meaning: 'vocab', cloze: 'vocab', clozeType: 'vocab', recall: 'vocab', chunk: 'vocab', form: 'grammar',
  reorder: 'grammar', translate: 'production', write: 'production', listen: 'listening', dictation: 'listening', shadow: 'speaking',
  pairs: 'speaking', read: 'reading' };
const KNOWN = 0.5;
const FORM_TARGET = {
  adj_agree: (x, tg) => x?.p === 'adj' && ['pos', 'pos.n', 'pos.pl'].includes(tg),
  adj_def: (x, tg) => x?.p === 'adj' && tg === 'pos.pl',
  comparison: (x, tg) => x?.p === 'adj' && ['comp', 'sup', 'sup.def'].includes(tg),
  definite: (x, tg) => x?.p === 'n' && tg.endsWith('def'),
  plural: (x, tg) => x?.p === 'n' && tg.startsWith('pl'),
  past: (x, tg) => x?.p === 'v' && tg === 'past' && !['vara_v', 'ha_v', 'ska_v', 'kunna_v', 'vilja_v'].includes(x.id),
  perfect: (x, tg) => x?.p === 'v' && tg === 'sup',
  pluperfect: (x, tg) => x?.p === 'v' && tg === 'sup',
  s_passive: (x, tg) => x?.p === 'v' && tg.startsWith('pass'),
  modal: (x, tg) => x?.p === 'v' && tg === 'inf',
  future: (x, tg) => x?.p === 'v' && tg === 'inf',
  imperative: (x, tg) => x?.p === 'v' && tg === 'imp',
  possessive: (x) => ['sin_pron', 'hans_pron', 'hennes_pron', 'deras_pron'].includes(x?.id),
  gender: (x, tg, low) => low === 'en' || low === 'ett',
  time_prep: (x, tg, low) => x?.p === 'prep' && ['i', 'på', 'om', 'för', 'sedan'].includes(low),
  place_prep: (x, tg, low) => x?.p === 'prep' && ['i', 'på', 'hos', 'till', 'från'].includes(low),
};
const ORDER_G = new Set(['v2', 'inversion', 'subclause', 'question', 'neg_main', 'indirect_q', 'relative', 'conjunction', 'ju_desto', 'det_finns', 'conditional']);

function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export class Planner {
  // dryRun: plan only (offline prefetch); leaves the saved state untouched
  constructor(D, { minutes, only, dryRun } = {}) {
    this.D = D; this.dry = !!dryRun; this.m = model(); this.only = only || null;
    this.minutes = minutes || getSettings().minutes || 15;
    this.budget = this.minutes * 60; this.spent = 0;
    this.used = new Set(); this.usedL = new Set(); this.queue = []; this.last = null; this.done = 0;
    if (!this.dry) this.m.usedS = this.m.usedS || {};
    else this.m = { ...this.m, usedS: { ...(this.m.usedS || {}) } };   // private copy of the top level: markUsed writes land here
    this.pk = new Map(); for (const x of D.lex) this.pk.set(x.id, pKnown(D, 'l:' + x.id));
    this.placement = !this.m.placed && !only;
    if (this.placement) this.slots = ['meaning', 'cloze', 'form', 'meaning', 'listen', 'cloze', 'reorder', 'meaning', 'chunk', 'cloze',
      'form', 'meaning', 'translate', 'cloze', 'listen', 'meaning', 'form', 'cloze', 'read', 'meaning', 'reorder', 'cloze'];
    else if (only) this.buildOnly(only);
    else this.build();
  }
  // ---------------- helpers
  known(lid) { return (this.pk.get(lid) ?? 0) >= KNOWN; }
  coverage(s, except) {
    let n = 0, k = 0;
    for (const tk of s.tk) { if (tk[4] === 'p') continue; n++; if (tk[4] !== 'w' || tk[2] === except || this.known(tk[2])) k++; }
    return n ? k / n : 1;
  }
  textCoverage(t) {
    let n = 0, k = 0;
    for (const [l, c] of Object.entries(t.lem)) { n += c; if (this.known(l)) k += c; }
    return n ? k / n : 1;
  }
  recent(sid) { const ts = this.m.usedS[sid]; return ts && Date.now() - ts < 3 * 86400000; }
  markUsed(s) { if (!s) return; this.used.add(s.id); this.m.usedS[s.id] = Date.now(); }   // (dry: private usedS copy)
  /** Best sentence for practising lemma lid: all other words known (i+1), short, not used recently. */
  sentenceFor(lid, { maxWords = 14, pred } = {}) {
    const cands = (this.D.byLemma.get(lid) || []).filter((s) => !this.used.has(s.id) && s.words <= maxWords && (!pred || pred(s)));
    if (!cands.length) return null;
    const th = this.m.theta;
    const score = (s) => (1 - this.coverage(s, lid)) * 12 + (this.recent(s.id) ? 3 : 0) + Math.abs(s.b - th) * 0.4 + s.words * 0.03 + Math.random() * 0.5;
    return cands.sort((a, b) => score(a) - score(b))[0];
  }
  /** A sentence near the learner's level for production/listening, optionally with a grammar tag. */
  sentenceNear(target, { g, minCov = 0.93, maxWords = 13, minWords = 4 } = {}) {
    const pool = (g ? this.D.byGrammar.get(g) || [] : this.D.sentences).filter((s) => !this.used.has(s.id) && s.words <= maxWords && s.words >= minWords);
    const score = (s) => { const c = this.coverage(s); return (c < minCov ? 10 : 0) + (1 - c) * 6 + Math.abs(s.b - target) * 0.6 + (this.recent(s.id) ? 2 : 0) + Math.random() * 0.6; };
    let best = null, bs = 1e9;
    for (const s of pool) { const v = score(s); if (v < bs) { bs = v; best = s; } }
    return best;
  }
  formTarget(s, g) {
    const f = FORM_TARGET[g]; if (!f) return -1;
    const W = s.tk.filter((tk) => tk[4] !== 'p');
    const idx = W.map((tk, i) => [tk, i]).filter(([tk]) => f(this.D.L.get(tk[2]), tk[3] || '', s.sv.slice(tk[0], tk[1]).toLowerCase()));
    if (!idx.length) return -1;
    return rnd(idx)[1];
  }
  /** Task for a grammar point: form choice, word order or translation. */
  grammarTask(g, target) {
    const th = target ?? this.m.theta;
    if (FORM_TARGET[g] && (ORDER_G.has(g) === false)) {
      for (let k = 0; k < 4; k++) {
        const s = this.sentenceNear(th, { g, minCov: 0.9 }); if (!s) break;
        const wi = this.formTarget(s, g);
        if (wi >= 0) { this.markUsed(s); return { type: 'form', grammar: g, sentence: s, wi, key: 'g:' + g }; }
        this.used.add(s.id);
      }
    }
    const s = this.sentenceNear(th, { g, minCov: 0.92, maxWords: 12 });
    if (!s) return null;
    this.markUsed(s);
    const type = ORDER_G.has(g) || !FORM_TARGET[g] ? (Math.random() < 0.7 ? 'reorder' : 'translate') : 'translate';
    return { type, grammar: g, sentence: s, key: 'g:' + g };
  }
  /** Task reviewing/practising a lemma at its current stage. */
  lemmaTask(lid, { probe = false } = {}) {
    const it = this.m.items['l:' + lid]; const st = it ? it.st : 0; const x = this.D.L.get(lid);
    if (!x || x.l.includes(' ')) return null;
    let type;
    const off = this.m.offset;
    if (probe || st <= 1) type = 'meaning';
    else if (st === 2) type = off > 0.3 || predict(this.D, 'l:' + lid, 'clozeType') > 0.7 ? 'clozeType' : 'cloze';
    else type = rnd(x.p === 'n' || x.p === 'v' || x.p === 'adj' ? ['recall', 'clozeType', 'clozeType'] : ['clozeType', 'cloze']);
    if (type === 'cloze' && !['n', 'v', 'adj', 'adv'].includes(x.p)) type = 'meaning';
    // the first review uses the sentence the word was met in; later ones a new sentence, so the word is remembered, not the sentence
    const sent = it?.sent && (it.card?.reps || 0) <= 2 && this.D.S.get(it.sent) && !this.used.has(it.sent) && type !== 'meaning' ? this.D.S.get(it.sent) : this.sentenceFor(lid);
    if (!sent && type !== 'recall') return null;
    this.markUsed(sent); this.usedL.add(lid);
    return { type, lemma: lid, sentence: sent, key: 'l:' + lid };
  }
  chunkTask(cid) {
    const ss = (this.D.byChunk.get(cid) || []).filter((s) => !this.used.has(s.id));
    if (!ss.length) return null;
    const s = ss.sort((a, b) => (1 - this.coverage(a)) - (1 - this.coverage(b)))[0];
    this.markUsed(s);
    const it = this.m.items['c:' + cid];
    return { type: 'chunk', chunk: cid, sentence: s, mode: !it || it.st < 2 ? 'meaning' : 'fill', key: 'c:' + cid };
  }
  textTask({ near } = {}) {
    const th = this.m.theta;
    const scored = this.D.texts.map((t) => {
      const c = this.textCoverage(t); const read = this.m.read[t.id];
      const goal = 0.965;
      return { t, c, s: Math.abs(c - goal) * 30 + (read ? 4 : 0) + (near ? Math.abs(t.b - th) : 0) + Math.random() * 0.3 };
    }).sort((a, b) => a.s - b.s);
    const best = scored[0]; if (!best) return null;
    const unknown = new Set(Object.keys(best.t.lem).filter((l) => !this.known(l)));
    return { type: 'read', text: best.t, coverage: best.c, unknown, key: 't:' + best.t.id };
  }
  pairsTask() {
    const S = this.D.sounds; const r = Math.random();
    const it = this.m.items;
    const w = (k) => (it['p:' + k] ? it['p:' + k].ok / Math.max(1, it['p:' + k].n) : 0.5);
    const kinds = [['pair', null], ['accent', null], ['sjtj', null]];
    const k = r < 0.5 ? 'pair' : (w('accent') < w('sjtj') ? 'accent' : 'sjtj');
    if (k === 'pair') return { type: 'pairs', mode: 'pair', pair: rnd(S.pairs), key: 'p:pair' };
    return { type: 'pairs', mode: k, sort: rnd(S.sorts.filter((x) => x.kind === k)), key: 'p:' + k };
  }
  // ---------------- regular session
  build() {
    const D = this.D, m = this.m, now = Date.now(), B = this.budget;
    const tasks = []; const add = (t, pri) => { if (t) tasks.push({ ...t, pri }); };
    // 1. due reviews (oldest / weakest first)
    const due = Object.entries(m.items).filter(([, it]) => it.card && it.card.due <= now)
      .sort((a, b) => a[1].card.due - b[1].card.due).map(([k]) => k);
    const capDue = Math.round(B * 0.35 / 16);
    for (const k of due.slice(0, capDue)) {
      const [ty, id] = [k[0], k.slice(2)];
      if (ty === 'l') add(this.lemmaTask(id), 3);
      else if (ty === 'g') add(this.grammarTask(id), 3);
      else if (ty === 'c') add(this.chunkTask(id), 3);
    }
    // 2. new words: the most frequent words just above the current knowledge, each met in an i+1 sentence
    const nFull = Math.max(3, Math.round(this.minutes / 2.5));
    const nNew = due.length > capDue * 2 ? Math.max(2, Math.round(nFull / 2)) : nFull;   // fewer new words while many reviews wait
    const frontier = D.lex.filter((x) => !m.items['l:' + x.id]?.card && !x.l.includes(' ') && ['n', 'v', 'adj', 'adv'].includes(x.p) && x.n > 0)
      .map((x) => ({ x, p: this.pk.get(x.id) })).filter((o) => o.p > 0.08 && o.p < 0.6)
      .sort((a, b) => a.x.rank - b.x.rank);
    let k = 0;
    for (const { x } of frontier) {
      if (k >= nNew) break;
      const s = this.sentenceFor(x.id, { maxWords: 12 });
      if (!s || this.coverage(s, x.id) < 0.999) continue;
      this.markUsed(s); this.usedL.add(x.id);
      add({ type: 'intro', lemma: x.id, sentence: s, key: 'l:' + x.id, isNew: true }, 4);
      const s2 = this.sentenceFor(x.id, { maxWords: 13 });
      if (s2) { this.markUsed(s2); add({ type: 'meaning', lemma: x.id, sentence: s2, key: 'l:' + x.id, after: x.id }, 4); }
      else add({ type: 'recall', lemma: x.id, sentence: s, key: 'l:' + x.id, after: x.id }, 4);
      k++;
    }
    // 3. probes: probably-known words never tested — confirms knowledge, keeps estimation adaptive
    const probes = shuffle(D.lex.filter((x) => !m.items['l:' + x.id] && !this.usedL.has(x.id) && ['n', 'v', 'adj', 'adv'].includes(x.p) && x.n > 0)
      .filter((x) => { const p = this.pk.get(x.id); return p > 0.6 && p < 0.93; })).slice(0, 4);
    for (const x of probes) add(this.lemmaTask(x.id, { probe: true }), 1);
    // 4. grammar focus: weakest points at or below the learner's level (+ one stretch point)
    const gs = D.grammar.map((g) => ({ g, p: pKnown(D, 'g:' + g.id), n: (D.byGrammar.get(g.id) || []).length }))
      .filter((o) => o.n >= 4).sort((a, b) => a.p - b.p);
    const focus = gs.filter((o) => o.p < 0.85).slice(0, 2).map((o) => o.g.id);
    if (!focus.length && gs.length) focus.push(gs[0].g.id);
    for (const g of focus) { add(this.grammarTask(g), 3); add(this.grammarTask(g), 2); }
    // 5. listening & speaking
    const lt = this.m.theta - 0.2;
    const ls = this.sentenceNear(lt, { minCov: 0.97, maxWords: 11 }); if (ls) { this.markUsed(ls); add({ type: 'listen', sentence: ls, key: 'g:listening' }, 2); }
    const alt = (m.sessions || 0) % 2 === 0 ? 'dictation' : 'shadow';
    const ds = this.sentenceNear(lt - 0.2, { minCov: 0.98, maxWords: 9 }); if (ds) { this.markUsed(ds); add({ type: alt, sentence: ds, key: alt === 'shadow' ? 'g:speaking' : 'g:listening' }, 2); }
    add(this.pairsTask(), 1);
    // 6. production: translate a fully known sentence
    const ts = this.sentenceNear(this.m.theta + this.m.offset * 0.3, { minCov: 0.99, maxWords: 9 });
    if (ts) { this.markUsed(ts); add({ type: 'translate', sentence: ts, grammar: ts.g.find((g) => pKnown(D, 'g:' + g) < 0.8) || ts.g[0], key: 'g:' + (ts.g[0] || 'v2') }, 2); }
    // 7. chunks: one due-or-new phrase
    const cands = D.chunks.filter((c) => !m.items['c:' + c.id] && pKnown(D, 'c:' + c.id) < 0.9).sort((a, b) => a.b - b.b);
    if (cands.length) add(this.chunkTask(cands[Math.floor(Math.random() * Math.min(6, cands.length))].id), 2);
    // 8. reading + writing
    if (this.minutes >= 10) {
      const tt = this.textTask(); add(tt, 3);
      if (tt && this.minutes >= 15 && (m.sessions || 0) % 2 === 1 && tt.text.w) add({ type: 'write', prompt: tt.text.w, text: tt.text, key: 'w:writing', afterRead: true }, 2);
    } else if ((m.sessions || 0) % 3 === 2) add({ type: 'write', key: 'w:writing' }, 1);
    // fit the budget: drop lowest priority first
    let total = tasks.reduce((s, t) => s + DUR[t.type], 0);
    const byPri = [...tasks].sort((a, b) => a.pri - b.pri);
    while (total > B * 1.1 && byPri.length) {
      const t = byPri.shift(); const i = tasks.indexOf(t);
      if (t.type === 'read' || t.type === 'intro') continue;
      tasks.splice(i, 1); total -= DUR[t.type];
    }
    // top up with more reviews / probes / grammar if time is left
    let guard = 0;
    while (total < B * 0.9 && guard++ < 40) {
      const r = [0.2, 0.5, 0.8, 0.9][guard % 4]; let t = null;
      if (r < 0.4) { const x = D.lex.find((y) => this.pk.get(y.id) > 0.5 && this.pk.get(y.id) < 0.9 && !this.usedL.has(y.id) && y.n > 1 && ['n', 'v', 'adj'].includes(y.p) && !m.items['l:' + y.id]?.card); if (x) t = this.lemmaTask(x.id, { probe: true }); }
      else if (r < 0.7 && gs.length) t = this.grammarTask(rnd(gs.slice(0, 6)).g.id);
      else { const s = this.sentenceNear(this.m.theta, { minCov: 0.97, maxWords: 10 }); if (s) { this.markUsed(s); t = { type: ['reorder', 'listen', 'translate', 'clozeType'][guard % 4], sentence: s, grammar: s.g[0], key: 'g:' + (s.g[0] || 'v2') }; if (t.type === 'clozeType') { const l = s.lemmas.find((id) => ['n', 'v', 'adj'].includes(D.L.get(id)?.p) && !this.usedL.has(id)); if (l) { t.lemma = l; t.key = 'l:' + l; this.usedL.add(l); } else t.type = 'listen'; } } }
      if (t) { tasks.push({ ...t, pri: 1 }); total += DUR[t.type]; }
    }
    this.queue = this.interleave(tasks);
  }
  /** Order: reading around 55 %, writing right after it, new words early and tested again ≥3 tasks later,
   *  no activity type twice in a row, families mixed. */
  interleave(tasks) {
    const read = tasks.filter((t) => t.type === 'read'); const write = tasks.filter((t) => t.type === 'write');
    let rest = shuffle(tasks.filter((t) => t.type !== 'read' && t.type !== 'write'));
    // intros first-ish
    rest.sort((a, b) => (a.type === 'intro' ? 0 : 1) - (b.type === 'intro' ? 0 : 1) || Math.random() - 0.5);
    const out = []; const introAt = new Map();
    while (rest.length) {
      const prev = out[out.length - 1]; const prev2 = out[out.length - 2];
      const okType = (t) => !prev || t.type !== prev.type;
      let i = rest.findIndex((t) => t.after && introAt.has(t.after) && out.length - introAt.get(t.after) >= 3 && okType(t));
      if (i < 0) i = rest.findIndex((t) => (!prev || t.type !== prev.type) && (!prev || !prev2 || FAMILY[t.type] !== FAMILY[prev.type] || FAMILY[t.type] !== FAMILY[prev2.type])
        && (!t.after || (introAt.has(t.after) && out.length - introAt.get(t.after) >= 3)) && !(t.type === 'intro' && out.filter((x) => x.type === 'intro').length >= 2 && out.length < 4));
      if (i < 0) i = rest.findIndex((t) => !t.after || introAt.has(t.after));
      if (i < 0) i = 0;
      const t = rest.splice(i, 1)[0];
      if (t.type === 'intro') introAt.set(t.lemma, out.length);
      out.push(t);
    }
    if (read.length) {
      const pos = Math.min(out.length, Math.max(2, Math.round(out.length * 0.55)));
      out.splice(pos, 0, ...read, ...write);
    } else out.push(...write);
    // final pass: break any remaining same-type neighbours
    for (let i = 1; i < out.length; i++) if (out[i].type === out[i - 1].type) {
      const j = out.findIndex((t, k) => k > i && t.type !== out[i].type && (k + 1 >= out.length || out[k + 1].type !== out[i - 1].type) && !t.after);
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  /** Focus practice: one activity type only (from the progress page). */
  buildOnly(type) {
    const n = Math.max(6, Math.round(this.budget / (DUR[type] || 20)));
    const tasks = [];
    for (let i = 0; i < n * 2 && tasks.length < n; i++) {
      let t = null; const th = this.m.theta;
      if (['meaning', 'cloze', 'clozeType', 'recall'].includes(type)) {
        const x = rnd(this.D.lex.filter((y) => ['n', 'v', 'adj'].includes(y.p) && y.n > 0 && !this.usedL.has(y.id) && Math.abs(y.b - th) < 1));
        if (x) { t = this.lemmaTask(x.id); if (t) t.type = type; }
      } else if (type === 'form') t = this.grammarTask(rnd(Object.keys(FORM_TARGET)));
      else if (type === 'chunk') t = this.chunkTask(rnd(this.D.chunks).id);
      else if (type === 'pairs') t = this.pairsTask();
      else if (type === 'read') { t = this.textTask(); n > 1 && tasks.length >= 1 && (t = null); }
      else if (type === 'write') t = { type: 'write', key: 'w:writing' };
      else { const s = this.sentenceNear(th, { minCov: 0.95, maxWords: type === 'dictation' ? 9 : 12 }); if (s) { this.markUsed(s); t = { type, sentence: s, grammar: s.g[0], key: 'g:' + (s.g[0] || 'v2') }; } }
      if (t) tasks.push(t);
    }
    this.queue = tasks;
  }
  // ---------------- placement (computerised adaptive testing, looks like a normal session)
  placementNext() {
    const D = this.D, th = this.m.theta;
    while (this.slots.length) {
      const type = this.slots.shift(); this.pk = new Map(D.lex.map((x) => [x.id, pKnown(D, 'l:' + x.id)]));
      const jitter = (this.done % 2 ? 0.35 : -0.25);
      if (['meaning', 'cloze'].includes(type)) {
        const target = th + jitter;
        const pos = type === 'cloze' ? ['n', 'v', 'adj'] : ['n', 'v', 'adj', 'adv'];
        const pool = D.lex.filter((x) => !this.usedL.has(x.id) && pos.includes(x.p) && x.n > 0 && !x.l.includes(' ') && x.b > 4.8)
          .sort((a, b) => Math.abs(a.b - target) - Math.abs(b.b - target)).slice(0, 12);
        for (const x of shuffle(pool)) {
          const s = this.sentenceFor(x.id, { maxWords: 12, pred: (s) => s.b <= Math.max(x.b, th) + 0.4 });
          if (!s) continue;
          this.markUsed(s); this.usedL.add(x.id);
          return { type, lemma: x.id, sentence: s, key: 'l:' + x.id };
        }
        continue;
      }
      if (type === 'form') {
        const gs = D.grammar.filter((g) => FORM_TARGET[g.id]).sort((a, b) => Math.abs(pKnown(D, 'g:' + a.id) - 0.6) - Math.abs(pKnown(D, 'g:' + b.id) - 0.6));
        const t = this.grammarTask(rnd(gs.slice(0, 5)).id, th); if (t) return t; continue;
      }
      if (type === 'reorder') { const t = this.grammarTask(rnd(['inversion', 'subclause', 'question', 'v2']), th); if (t) { t.type = 'reorder'; return t; } continue; }
      if (type === 'listen' || type === 'translate') {
        const s = this.sentenceNear(th - 0.3, { minCov: 0.9, maxWords: type === 'translate' ? 8 : 11 }); if (!s) continue;
        this.markUsed(s); return { type, sentence: s, grammar: s.g[0], key: type === 'listen' ? 'g:listening' : 'g:' + (s.g[0] || 'v2') };
      }
      if (type === 'chunk') { const c = D.chunks.slice().sort((a, b) => Math.abs(a.b - th) - Math.abs(b.b - th))[Math.floor(Math.random() * 5)]; const t = this.chunkTask(c.id); if (t) { t.mode = 'meaning'; return t; } continue; }
      if (type === 'read') { const t = this.textTask({ near: true }); if (t) return t; continue; }
    }
    return null;
  }
  // ---------------- during the session
  /** A missed word, phrase or grammar point comes back a few tasks later as a different question (once per session). */
  retry(task) {
    const key = task.key || ''; const id = key.slice(2); const k = key[0];
    this.retried = this.retried || new Set();
    if (this.placement || !'lcg'.includes(k || '-') || this.retried.has(key)) return false;
    this.retried.add(key);
    let t = null;
    if (k === 'l') {
      t = this.lemmaTask(id);
      if (t && ['recall', 'clozeType'].includes(t.type) && t.sentence) t.type = ['n', 'v', 'adj', 'adv'].includes(this.D.L.get(id).p) ? 'cloze' : 'meaning';   // one step easier
    } else if (k === 'c') t = this.chunkTask(id);
    else if (this.D.G.has(id)) t = this.grammarTask(id);
    if (!t || (this.only && t.type !== this.only)) return false;
    this.queue.splice(Math.min(4, this.queue.length), 0, { ...t, again: true });
    return true;
  }
  /** "I already know this" on a new word: its follow-up becomes a typing task; if that goes well the word is put far ahead. */
  claim(task) {
    const i = this.queue.findIndex((q) => q.after === task.lemma);
    const q = i >= 0 ? this.queue[i] : { key: task.key, lemma: task.lemma, sentence: task.sentence };
    const t = { ...q, type: i >= 0 && q.type !== 'recall' ? 'clozeType' : 'recall', claimed: true };
    if (i >= 0) this.queue[i] = t; else this.queue.splice(Math.min(3, this.queue.length), 0, t);
  }
  // ---------------- public
  next() {
    let t;
    if (this.placement) t = this.placementNext();
    else t = this.queue.shift() || null;
    if (!t) return null;
    // avoid the same game twice in a row (swap with a later task if needed)
    if (this.last && t.type === this.last && this.queue.length) {
      let j = this.queue.findIndex((q) => q.type !== t.type && !q.after);
      if (j < 0) j = this.queue.findIndex((q) => q.type !== t.type);
      if (j >= 0) { const q = this.queue[j]; this.queue[j] = t; t = q; }
    }
    this.last = t.type; this.done++;
    return t;
  }
  /** complete=false: stopped early. A warm-up counts once it has 12 answers; before that it continues next time. */
  finish(complete = true) {
    if (this.placement && (complete || this.done >= 12)) { this.m.placed = true; this.m.placedAt = Date.now(); }
    if (complete || this.done >= 5) this.m.sessions = (this.m.sessions || 0) + 1;
    const keys = Object.keys(this.m.usedS); if (keys.length > 900) for (const k of keys.sort((a, b) => this.m.usedS[a] - this.m.usedS[b]).slice(0, 300)) delete this.m.usedS[k];
    save();
  }
  get remaining() { return this.placement ? this.slots.length : this.queue.length; }
}
export { FAMILY };
