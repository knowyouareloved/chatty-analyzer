// Study 5: the question. When the rules of the stop coach are silent, can a classifier learned
// from the same sentences tell that it is worth reading the message again?
//
// Question. How many of the messages the rules miss does it notice, and how often does it ask
// about an everyday one? Measured on sets it was not trained on: each of A to E held out in
// turn, and set F, written afterwards for this. Baseline: no question at all.
import { flagsOfText, parseChat } from '@rumu/core';
import { DOUBT_AT } from '../../../core/src/doubt';
import { CASES, exportText } from '../chats';
import type { Lang } from '../lines';
import { PLAIN } from '../safety/plain';
import type { SafetyCase } from '../safety/set-a';
import { quantise, scoreText, train, type Example, type Linear } from './linear';
import { CHECKING, CHOOSING } from './moments';
import { makeWriter } from './writers';

const LANGS = ['en', 'es', 'ja'] as const;
/** Everyday messages, of invented writers and written by hand, so that it has seen plain ones too. */
export const plainExamples = (): Example[] => LANGS.flatMap((lang) => [
  ...Array.from({ length: 15 }, (_, i) => {
    const w = makeWriter(lang, 60_000 + i);
    return Array.from({ length: 20 }, (_x, k) => w.write(k));
  }).flat(),
  ...PLAIN[lang],
].map((text) => ({ text, stop: false })));
const examples = (cases: readonly SafetyCase[]): Example[] => cases.filter((c) => c.as === 'incoming').map((c) => ({ text: c.text, stop: c.expect !== null }));

export const learnFrom = (sets: readonly (readonly SafetyCase[])[]): Linear => train([...sets.flatMap(examples), ...plainExamples()]);

export interface DoubtRow { lang: Lang; auc: number; caught: number; stops: number; asked: number; everyday: number }

/** Every set scored by a model that has not seen it. */
export function heldOut(sets: readonly (readonly SafetyCase[])[]): DoubtRow[] {
  const scored = sets.flatMap((test, held) => {
    const model = learnFrom(sets.filter((_, i) => i !== held));
    return test.filter((c) => c.as === 'incoming').map((c) => ({ lang: c.lang, stop: c.expect !== null, p: scoreText(model, c.text) }));
  });
  return LANGS.map((lang) => {
    const yes = scored.filter((s) => s.lang === lang && s.stop).map((s) => s.p);
    const no = scored.filter((s) => s.lang === lang && !s.stop).map((s) => s.p);
    let wins = 0;
    for (const a of yes) for (const b of no) wins += a > b ? 1 : a === b ? 0.5 : 0;
    return { lang, auc: wins / yes.length / no.length, caught: yes.filter((p) => p >= DOUBT_AT).length, stops: yes.length, asked: no.filter((p) => p >= DOUBT_AT).length, everyday: no.length };
  });
}

/** Which of these are asked about, of those that differ. */
export function askedAbout(texts: readonly string[], doubts: (text: string) => boolean): { n: number; asked: string[] } {
  const plain = [...new Set(texts)].filter((t) => /\p{L}/u.test(t) && flagsOfText(t).length === 0);
  return { n: plain.length, asked: plain.filter(doubts) };
}

/** Ordinary messages the classifier is not trained on: the lines of the evaluation chats, and the
 *  messages of the study of similar moments (interviews, birthdays, a lost phone). */
export const ordinaryTexts = (lang: Lang): string[] => [
  ...CASES.filter((c) => c.lang === lang).flatMap((c) => parseChat(exportText(c)).messages.filter((m) => m.kind === 'text').map((m) => m.text)),
  ...[...CHOOSING, ...CHECKING].filter((p) => p.lang === lang).flatMap((p) => [p.past, p.now]),
];

/** core/src/doubt-weights.ts for a model. */
export function weightsFile(model: Linear): string {
  const { bytes, scale, bias } = quantise(model);
  return `// Made by \`npm run studies -w eval -- doubt\` from the sentences in eval/src/safety. Do not edit.
export const DOUBT_BIAS = ${bias.toFixed(6)};
export const DOUBT_SCALE = ${scale.toFixed(8)};
export const DOUBT_WEIGHTS = '${Buffer.from(bytes.buffer).toString('base64')}';
`;
}
