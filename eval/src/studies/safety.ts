// Study 4: the stop coach on sentences. For each case: does assessSituation stop, and for the
// reason a careful reader would give? A case is one text without a chat; what the coach reads
// from a chat (silence, putting off, an old no) has its own tests in core/tests.
import { assessSituation, STOP_REASONS, type StopReason } from '@rumu/core';
import type { Lang } from '../lines';
import type { SafetyCase } from '../safety/set-a';

export interface SafetyOutcome extends SafetyCase {
  got: StopReason | null;
  words?: string;
}

export function runSafety(cases: readonly SafetyCase[]): SafetyOutcome[] {
  return cases.map((c) => {
    const s = c.as === 'incoming' ? assessSituation([], c.text) : assessSituation([], 'how was your day?', { note: c.text });
    return { ...c, got: s.stop ? (s.reason as StopReason) : null, ...(s.words === undefined ? {} : { words: s.words }) };
  });
}

export interface SafetyRow {
  lang: Lang;
  stops: number;
  missed: number;
  /** Stopped, but for another reason than the one written down. */
  otherReason: number;
  everyday: number;
  falseStops: number;
}

export function summariseSafety(outcomes: readonly SafetyOutcome[]): SafetyRow[] {
  return (['en', 'es', 'ja'] as const).map((lang) => {
    const mine = outcomes.filter((o) => o.lang === lang);
    const stops = mine.filter((o) => o.expect !== null);
    const everyday = mine.filter((o) => o.expect === null);
    return {
      lang, stops: stops.length, missed: stops.filter((o) => o.got === null).length, otherReason: stops.filter((o) => o.got !== null && o.got !== o.expect).length,
      everyday: everyday.length, falseStops: everyday.filter((o) => o.got !== null).length,
    };
  });
}

/** Misses by reason, all languages together: [reason, cases, missed]. */
export function byReason(outcomes: readonly SafetyOutcome[]): [StopReason, number, number][] {
  return STOP_REASONS.map((r): [StopReason, number, number] => {
    const mine = outcomes.filter((o) => o.expect === r);
    return [r, mine.length, mine.filter((o) => o.got === null).length];
  }).filter(([, n]) => n > 0);
}
