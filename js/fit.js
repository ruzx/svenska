// How well a text fits the learner: share of running words already known (lexical coverage).
// ≥ 98.5 % easy · 95–98.5 % just right (Hu & Nation 2000; Nation 2006) · 90–95 % challenge · < 90 % hard for now.
export function fitOf(text, known) {
  let n = 0, k = 0;
  for (const [l, c] of Object.entries(text.lem)) { n += c; if (known(l)) k += c; }
  const c = n ? k / n : 1;
  const key = c >= 0.985 ? 'fitEasy' : c >= 0.95 ? 'fitRight' : c >= 0.9 ? 'fitChallenge' : 'fitHard';
  return { c, key };
}
