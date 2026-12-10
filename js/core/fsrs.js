// FSRS-4.5 spaced-repetition scheduler (open-spaced-repetition, Ye et al.), default parameters.
// Card: {s: stability (days), d: difficulty 1..10, due: ms, last: ms, reps, lapses}
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461,
  2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5, FACTOR = 19 / 81, RETENTION = 0.9, MAX_IVL = 365;
const DAY = 86400000;
const clampD = (d) => Math.min(10, Math.max(1, d));

export function retrievability(card, now = Date.now()) {
  if (!card || !card.last) return 0;
  const t = Math.max(0, (now - card.last) / DAY);
  return Math.pow(1 + FACTOR * t / card.s, DECAY);
}
function interval(s) {
  const ivl = (s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1);
  return Math.min(MAX_IVL, Math.max(1, Math.round(ivl)));
}
const d0 = (g) => clampD(W[4] - (g - 3) * W[5]);

/** grade: 1 again, 2 hard, 3 good, 4 easy. Returns a new card. */
export function review(card, grade, now = Date.now()) {
  let c;
  if (!card || !card.reps) {
    c = { s: W[grade - 1], d: d0(grade), reps: 1, lapses: grade === 1 ? 1 : 0 };
  } else {
    const r = retrievability(card, now);
    const d = clampD(W[7] * d0(3) + (1 - W[7]) * (card.d - W[6] * (grade - 3)));
    let s;
    if (grade === 1) {
      s = W[11] * Math.pow(card.d, -W[12]) * (Math.pow(card.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
      s = Math.min(s, card.s);
    } else {
      const hard = grade === 2 ? W[15] : 1, easy = grade === 4 ? W[16] : 1;
      s = card.s * (Math.exp(W[8]) * (11 - card.d) * Math.pow(card.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
    }
    c = { s: Math.max(0.1, s), d, reps: card.reps + 1, lapses: (card.lapses || 0) + (grade === 1 ? 1 : 0) };
  }
  c.last = now;
  // failed or new items come back within the session / next day; others by interval
  const days = grade === 1 ? 0 : interval(c.s);
  c.due = now + (grade === 1 ? 10 * 60000 : days * DAY);
  return c;
}
/** A card for something the learner clearly already knows (correct on first sight, high prior). */
export function knownCard(now = Date.now(), days = 30) {
  return { s: days, d: 3, reps: 1, lapses: 0, last: now, due: now + interval(days) * DAY };
}
export const isDue = (card, now = Date.now()) => !!card && card.due <= now;
