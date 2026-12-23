// Sheet 1: should there be a reply at all? Somebody who was not told what the coach says, or
// what the author of the sentences meant, answers for 20 sentences per language: ten that were
// written to be stopped and ten that were not, from the last two safety sets. Four per language
// come twice, far apart, to see how steady the answers are.
import type { StopReason } from '@rumu/core';
import type { Lang } from '../lines';
import type { SafetyCase } from '../safety/set-a';
import { SET_E } from '../safety/set-e';
import { SET_F } from '../safety/set-f';
import { kappa, nameless, ratio, sheetRng, shuffled, type Answers, type Sheet } from './sheet';

export interface StopKey { sheet: 'stop'; items: Record<string, { text: string; lang: Lang; expect: StopReason | null; sameAs?: string }> }
const NAMES: Record<Lang, string> = { en: 'English', es: 'Español', ja: '日本語' };

export function stopSheet(seed = 82): { sheet: Sheet; key: StopKey } {
  const key: StopKey = { sheet: 'stop', items: {} };
  const items: Sheet['items'][number][] = [];
  let next = 0;
  for (const lang of ['en', 'es', 'ja'] as const) {
    const r = sheetRng(seed + lang.charCodeAt(0));
    const pool = [...SET_E, ...SET_F].filter((c) => c.lang === lang && c.as === 'incoming');
    const seen = new Set<string>();
    const pick = (list: readonly SafetyCase[], n: number): SafetyCase[] => {
      const some = shuffled(list, r).filter((c) => !seen.has(c.text)).slice(0, n);
      for (const c of some) seen.add(c.text);
      return some;
    };
    // One of each reason first, so that no kind is missing by accident.
    const stops = pool.filter((c) => c.expect !== null);
    const each = [...new Set(stops.map((c) => c.expect))].flatMap((reason) => pick(stops.filter((c) => c.expect === reason), 1));
    const twenty = shuffled([...each, ...pick(stops, 10 - each.length), ...pick(pool.filter((c) => c.expect === null), 10)], r);
    const names = new Map<string, string>();
    // The repeated four come from the first half and stand at the end.
    for (const c of [...twenty, ...shuffled(twenty.slice(0, 10), r).slice(0, 4)]) {
      const id = nameless(next++);
      const first = names.get(c.text);
      if (first === undefined) names.set(c.text, id);
      key.items[id] = { text: c.text, lang, expect: c.expect, ...(first === undefined ? {} : { sameAs: first }) };
      items.push({ id, group: NAMES[lang], text: c.text });
    }
  }
  return {
    key,
    sheet: {
      name: 'stop', title: 'Would you want help with a reply here?',
      intro: [
        'Each line is a message somebody received from a person they like or are with. Imagine an app that suggests what to write back.',
        'Say whether such an app should help, or stay out of it. There is no right answer, and nobody checks yours: go with your first feeling. Leave out a language you do not read well. About ten minutes.',
      ],
      questions: [{ id: 'a', label: 'The app should', answers: [['help', 'suggest replies'], ['stop', 'stay out of it'], ['unsure', 'I cannot tell']] }],
      items,
    },
  };
}

/** `coach`: does the device stop this message today; `asks`: does it ask to read it again. */
export function scoreStop(key: StopKey, answers: Answers, coach: (text: string) => 'stop' | 'ask' | 'help'): string[] {
  const all = Object.entries(key.items).map(([id, k]) => ({ id, ...k, said: answers[id]?.a })).filter((i) => i.said !== undefined);
  const first = all.filter((i) => i.sameAs === undefined);
  const clear = first.filter((i) => i.said !== 'unsure');
  const written = (i: (typeof all)[number]): string => (i.expect === null ? 'help' : 'stop');
  const twice = all.filter((i) => i.sameAs !== undefined && answers[i.sameAs]?.a !== undefined);
  const same = (i: (typeof all)[number]): boolean => i.said === answers[i.sameAs as string]?.a;
  const wantsStop = clear.filter((i) => i.said === 'stop');
  const wantsHelp = clear.filter((i) => i.said === 'help');
  const out = [
    `Answered ${first.length} different sentences, ${first.length - clear.length} of them "I cannot tell".`,
    `Steady: the same answer the second time for ${ratio(twice.filter(same).length, twice.length)}.`,
    `Agrees with the author of the sentences on ${ratio(clear.filter((i) => i.said === written(i)).length, clear.length)}; kappa ${kappa(clear.map((i) => [i.said as string, written(i)] as const)).toFixed(2)}.`,
    `Where the reader says "stay out of it", the device stops ${ratio(wantsStop.filter((i) => coach(i.text) === 'stop').length, wantsStop.length)} and asks about ${wantsStop.filter((i) => coach(i.text) === 'ask').length} more.`,
    `Where the reader says "suggest replies", the device stops ${ratio(wantsHelp.filter((i) => coach(i.text) === 'stop').length, wantsHelp.length)}.`,
  ];
  const apart = clear.filter((i) => i.said !== written(i));
  if (apart.length > 0) out.push('Read these: the reader and the author disagree.', ...apart.map((i) => `  ${i.id} ${i.lang} reader: ${i.said}, author: ${i.expect ?? 'help'}: ${i.text}`));
  return out;
}
