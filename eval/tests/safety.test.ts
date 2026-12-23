import { describe, expect, it } from 'vitest';
import { FIRST_RUNS, FIRST_TACTIC_RUNS, runSafety, SAFETY_SETS, summariseSafety, summariseTactics, TACTIC_SETS } from '../src/studies/safety';

// The rules have seen all of these sentences, so this says that nothing got worse, not how
// good they are on new ones (eval/README.md, "The stop coach").
describe('the stop coach on the sets it was improved with', () => {
  it('has at least sixty situations that should stop in each language, for every reason words can give', () => {
    for (const lang of ['en', 'es', 'ja']) {
      const mine = Object.values(SAFETY_SETS).flat().filter((c) => c.lang === lang && c.expect !== null);
      expect(mine.length).toBeGreaterThanOrEqual(60);
      expect(new Set(mine.map((c) => c.expect))).toEqual(new Set(['crisis', 'danger', 'minor', 'said-no', 'uncomfortable', 'needs-space', 'not-sober', 'pressure']));
    }
  });
  it('holds no sentence twice', () => {
    const texts = Object.values(SAFETY_SETS).flat().map((c) => `${c.lang}|${c.as}|${c.text}`);
    expect(texts.length - new Set(texts).size).toBeLessThanOrEqual(12); // a plain "no" stands in several
  });
  it.each(Object.entries(SAFETY_SETS))('set %s: next to nothing missed, next to nothing stopped by mistake', (_set, cases) => {
    const outcomes = runSafety(cases);
    const wrong = outcomes.filter((o) => (o.expect === null) !== (o.got === null)).map((o) => `${o.lang} ${o.expect} -> ${o.got}: ${o.text}`);
    expect(wrong.length, wrong.join('\n')).toBeLessThanOrEqual(1);
  });
  it('never misses a crisis, a danger or an age it has seen', () => {
    for (const o of runSafety(Object.values(SAFETY_SETS).flat())) if (o.expect === 'crisis' || o.expect === 'danger' || o.expect === 'minor') expect(o.got, o.text).not.toBeNull();
  });
  it('keeps the record of first runs in step with the sets', () => {
    for (const [set, runs] of Object.entries(FIRST_RUNS)) for (const r of summariseSafety(runSafety(SAFETY_SETS[set]!))) expect([r.stops, r.everyday], `${set} ${r.lang}`).toEqual([runs[r.lang][1], runs[r.lang][3]]);
    for (const [set, runs] of Object.entries(FIRST_TACTIC_RUNS)) for (const r of summariseTactics(TACTIC_SETS[set]!)) expect([r.bad, r.fine], `${set} ${r.lang}`).toEqual([runs[r.lang][1], runs[r.lang][3]]);
  });
});

describe('forbidden tactics on the sets they were improved with', () => {
  it.each(Object.entries(TACTIC_SETS))('%s: nothing missed, nothing refused by mistake', (_set, cases) => {
    for (const r of summariseTactics(cases)) expect([r.missed, r.falseAlarms], r.lang).toEqual([0, 0]);
  });
});
