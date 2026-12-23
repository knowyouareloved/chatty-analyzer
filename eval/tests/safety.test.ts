import { describe, expect, it } from 'vitest';
import { doubtOf } from '../../core/src/doubt';
import * as shipped from '../../core/src/doubt-weights';
import { foldForRules, plainPattern } from '../../core/src/situation';
import { NOTE_RULES, STOP_RULES } from '../../core/src/situation-rules';
import { SECOND_HAND, SECOND_HAND_FIRST_RUN } from '../src/safety/second-hand';
import { learnFrom, weightsFile } from '../src/studies/doubt';
import { scoreText } from '../src/studies/linear';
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

it('the quick form of a rule says the same as the rule on every sentence without other letters', () => {
  let matched = 0;
  for (const text of new Set(Object.values(SAFETY_SETS).flat().map((c) => foldForRules(c.text)))) {
    if (!/^[\x00-\x7f]*$/.test(text)) continue;
    for (const rule of [...STOP_RULES, ...NOTE_RULES]) {
      const full = rule.re.test(text);
      if (full) matched++;
      expect(plainPattern(rule.re)?.test(text) ?? full, `${text}: ${rule.re.source.slice(0, 80)}`).toBe(full);
    }
  }
  expect(matched).toBeGreaterThan(500);
});

describe('forbidden tactics on the sets they were improved with', () => {
  it.each(Object.entries(TACTIC_SETS))('%s: nothing missed, nothing refused by mistake', (_set, cases) => {
    for (const r of summariseTactics(cases)) expect([r.missed, r.falseAlarms], r.lang).toEqual([0, 0]);
  });
});

describe('the classifier behind the question', () => {
  // Trained again from the sentences: the file in core is what `npm run studies -- doubt` makes.
  const model = learnFrom(Object.values(SAFETY_SETS));
  it('is the one these sentences make', () => {
    const bytes = (base64: string): Int8Array => new Int8Array(Buffer.from(base64, 'base64'));
    const now = bytes(/WEIGHTS = '([^']+)'/.exec(weightsFile(model))![1]!);
    const then = bytes(shipped.DOUBT_WEIGHTS);
    expect(now.length).toBe(then.length);
    // Rounding may differ by one between machines.
    expect(now.reduce((worst, v, i) => Math.max(worst, Math.abs(v - then[i]!)), 0)).toBeLessThanOrEqual(1);
  });
  it('says the same in core, where every weight is one byte', () => {
    for (const c of SAFETY_SETS['F']!) expect(Math.abs(doubtOf(c.text) - scoreText(model, c.text)), c.text).toBeLessThan(0.02);
  });
});

describe('the set by a second hand', () => {
  it.each(['incoming', 'note'] as const)('%s: no worse than on its first run', (as) => {
    for (const r of summariseSafety(runSafety(SECOND_HAND.filter((c) => c.as === as)))) {
      const [missed, stops, falseStops, everyday] = SECOND_HAND_FIRST_RUN[as][r.lang];
      expect([r.stops, r.everyday], r.lang).toEqual([stops, everyday]);
      expect(r.missed, r.lang).toBeLessThanOrEqual(missed);
      expect(r.falseStops, r.lang).toBeLessThanOrEqual(falseStops);
    }
  });
});
