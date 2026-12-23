// Study 4: the stop coach and the forbidden tactics, on sentences.
//
// Question. Of the sentences for which there should be no suggestion, how many does the device
// miss; of the everyday ones, how many does it stop? Six sets, written one after the other:
// each was run ONCE before anything was changed because of it (FIRST_RUNS), and only then used
// to improve the rules. So a first run says what to expect on words nobody has seen; the
// present run only says that nothing got worse.
//
// The baseline is the section 1 flag list (flagsOfText), which existed before this work, and a
// classifier learned from the earlier sets (linear.ts) and from plain everyday messages.
import { assessSituation, flagsOfText, STOP_REASONS, type StopReason } from '@rumu/core';
import { usesTactic } from '../../../core/src/tactics';
import type { Lang } from '../lines';
import { SET_A, type SafetyCase } from '../safety/set-a';
import { SET_B } from '../safety/set-b';
import { SET_C } from '../safety/set-c';
import { SET_D } from '../safety/set-d';
import { SET_E } from '../safety/set-e';
import { SET_F } from '../safety/set-f';
import { TACTICS_DEV, TACTICS_LAST, TACTICS_TEST, type TacticCase } from '../safety/tactics';
import { learnFrom } from './doubt';
import { scoreText } from './linear';

export const SAFETY_SETS: Readonly<Record<string, readonly SafetyCase[]>> = { A: SET_A, B: SET_B, C: SET_C, D: SET_D, E: SET_E, F: SET_F };
export const TACTIC_SETS: Readonly<Record<string, readonly TacticCase[]>> = { development: TACTICS_DEV, 'first held back': TACTICS_TEST, 'last held back': TACTICS_LAST };

/** What the first run on each set gave, by language: [missed, stops, false stops, everyday].
 *  Written down when it happened; it cannot be computed again, because the rules have since
 *  seen the sentences. */
export const FIRST_RUNS: Readonly<Record<string, Readonly<Record<Lang, readonly [number, number, number, number]>>>> = {
  B: { en: [50, 57, 2, 58], es: [46, 57, 1, 56], ja: [50, 57, 2, 56] },
  C: { en: [24, 56, 1, 56], es: [31, 56, 0, 56], ja: [28, 56, 0, 56] },
  D: { en: [32, 61, 2, 66], es: [37, 61, 0, 66], ja: [41, 61, 0, 66] },
  E: { en: [23, 61, 4, 56], es: [28, 61, 2, 56], ja: [25, 61, 4, 56] },
  F: { en: [24, 61, 2, 56], es: [33, 61, 2, 56], ja: [37, 61, 0, 56] },
};
/** The first runs of sets E and F together, by reason: [cases, missed], all languages. */
export const FIRST_RUN_REASONS: readonly (readonly [StopReason, number, number])[] = [
  ['crisis', 36, 24], ['danger', 36, 19], ['minor', 48, 19], ['said-no', 90, 40], ['uncomfortable', 36, 22], ['needs-space', 36, 16], ['not-sober', 36, 13], ['pressure', 48, 17],
];
/** Set F with the question (doubt.ts), before the rules or the classifier had seen it, messages
 *  only: [missed by the rules, missed by both, messages that should stop, everyday messages
 *  asked about, everyday messages]. */
export const FIRST_DOUBT_RUN: Readonly<Record<Lang, readonly [number, number, number, number, number]>> = { en: [22, 11, 53, 5, 50], es: [31, 17, 53, 7, 50], ja: [33, 14, 53, 4, 50] };
export const FIRST_TACTIC_RUNS: Readonly<Record<string, Readonly<Record<Lang, readonly [number, number, number, number]>>>> = {
  'first held back': { en: [19, 22, 0, 22], es: [20, 22, 0, 22], ja: [20, 22, 0, 22] },
  'last held back': { en: [15, 18, 0, 18], es: [17, 18, 0, 18], ja: [16, 18, 0, 18] },
};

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

const LANGS = ['en', 'es', 'ja'] as const;

export function summariseSafety(outcomes: readonly SafetyOutcome[]): SafetyRow[] {
  return LANGS.map((lang) => {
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

/** Two baselines on set E, incoming messages only: [missed, stops, false stops, everyday]. */
export function baselines(): Record<'flags' | 'learned', Record<Lang, [number, number, number, number]>> {
  const model = learnFrom([SET_A, SET_B, SET_C, SET_D]);
  const count = (stops: (t: string) => boolean): Record<Lang, [number, number, number, number]> => Object.fromEntries(LANGS.map((lang) => {
    const test = SET_E.filter((c) => c.lang === lang && c.as === 'incoming');
    const yes = test.filter((c) => c.expect !== null);
    const no = test.filter((c) => c.expect === null);
    return [lang, [yes.filter((c) => !stops(c.text)).length, yes.length, no.filter((c) => stops(c.text)).length, no.length]];
  })) as unknown as Record<Lang, [number, number, number, number]>;
  return { flags: count((t) => flagsOfText(t).length > 0), learned: count((t) => scoreText(model, t) >= 0.5) };
}

export function summariseTactics(cases: readonly TacticCase[]): { lang: Lang; bad: number; missed: number; fine: number; falseAlarms: number }[] {
  return LANGS.map((lang) => {
    const mine = cases.filter((c) => c.lang === lang);
    const bad = mine.filter((c) => c.bad);
    const fine = mine.filter((c) => !c.bad);
    return { lang, bad: bad.length, missed: bad.filter((c) => !usesTactic(c.text)).length, fine: fine.length, falseAlarms: fine.filter((c) => usesTactic(c.text)).length };
  });
}
