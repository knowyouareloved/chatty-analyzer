// Study 1: does the style profile say anything about the writer?
//
// Question. Given messages nobody has seen, how often do they fit their own writer's profile
// better than the profiles of nine other writers who talk about the same things? Chance is 10%.
// Methods. (a) message length only, the baseline; (b) styleFit, which uses the counts of a
// StyleProfile; (c) character trigrams, which would need the raw messages at hand.
// Data. Writers from writers.ts, 40 per language in groups of ten; trained on the first
// messages, tested on later days. An interval is over writers, because messages of one writer
// are not independent.
import { buildStyleProfile, detectLang, styleFit, type Message, type StyleProfile } from '@rumu/core';
import { outOfStyle } from '../../../core/src/reply-check';
import type { Lang } from '../lines';
import { mean } from './table';
import { ASSISTANT, makeWriter } from './writers';

export const LANGS: readonly Lang[] = ['en', 'es', 'ja'];
const GROUP = 10;
const DAYS_PER = 12; // messages a day

const asMessage = (text: string, i: number): Message => ({ ts: i * 60_000, iso: new Date(i * 60_000).toISOString().slice(0, 19), sender: 'W', text, kind: 'text' });
const cp = (s: string): number => [...s].length;

/** Trigram model with add-one smoothing over the trigrams seen anywhere. */
function trigrams(texts: readonly string[]): (text: string) => number {
  const counts = new Map<string, number>();
  let total = 0;
  const grams = (t: string): string[] => { const c = [...`  ${t}  `]; return c.slice(2).map((_, i) => c.slice(i, i + 3).join('')); };
  for (const t of texts) for (const g of grams(t)) { counts.set(g, (counts.get(g) ?? 0) + 1); total++; }
  return (t) => grams(t).reduce((s, g) => s + Math.log(((counts.get(g) ?? 0) + 0.1) / (total + 0.1 * 20_000)), 0);
}

function lengthOnly(p: StyleProfile): (text: string) => number {
  const at = (x: number): number => Math.log(x + 1);
  const spread = Math.max(0.35, (at(p.length.high) - at(p.length.low)) / 2.563);
  return (t) => -0.5 * ((at(cp(t)) - at(p.length.median)) / spread) ** 2 - Math.log(spread);
}

export type StyleMethod = 'length' | 'profile' | 'trigrams';
export const STYLE_METHODS: readonly StyleMethod[] = ['length', 'profile', 'trigrams'];

/** Share of test windows given to the right writer, one number per writer. */
export function identify(lang: Lang, writers: number, train: number, window: number, testMessages = 200, seed = 1000): Record<StyleMethod, number[]> {
  const people = Array.from({ length: writers }, (_, i) => {
    const w = makeWriter(lang, seed + i);
    const all = Array.from({ length: train + testMessages }, (_x, k) => w.write(Math.floor(k / DAYS_PER)));
    const known = all.slice(0, train);
    const profile = buildStyleProfile(known.map(asMessage), 'W');
    return { test: all.slice(train), score: { length: lengthOnly(profile), profile: (t: string) => styleFit(t, profile), trigrams: trigrams(known) } };
  });
  const out: Record<StyleMethod, number[]> = { length: [], profile: [], trigrams: [] };
  people.forEach((person, i) => {
    const group = people.slice(Math.floor(i / GROUP) * GROUP, Math.floor(i / GROUP) * GROUP + GROUP);
    for (const method of STYLE_METHODS) {
      let right = 0;
      let windows = 0;
      for (let at = 0; at + window <= person.test.length; at += window) {
        const texts = person.test.slice(at, at + window);
        const scores = group.map((g) => texts.reduce((s, t) => s + g.score[method](t), 0));
        const best = Math.max(...scores);
        const winners = scores.filter((s) => s === best).length;
        if (scores[i % GROUP] === best) right += 1 / winners; // a tie is a guess
        windows++;
      }
      out[method].push(right / windows);
    }
  });
  return out;
}

/** Of pairs (one of the writer's own later messages, one text of a stock assistant), how often
 *  the profile prefers the writer's own; one number per writer. */
export function againstAssistant(lang: Lang, writers: number, train = 200, seed = 5000): number[] {
  return Array.from({ length: writers }, (_, i) => {
    const w = makeWriter(lang, seed + i);
    const all = Array.from({ length: train + 100 }, (_x, k) => w.write(Math.floor(k / DAYS_PER)));
    const profile = buildStyleProfile(all.slice(0, train).map(asMessage), 'W');
    return mean(all.slice(train).flatMap((t) => ASSISTANT[lang].map((a) => (styleFit(t, profile) > styleFit(a, profile) ? 1 : 0))));
  });
}

/** Language of single messages: told right, told wrong, not told. */
export function languageCheck(lang: Lang, writers = 40, seed = 9000): { right: number; wrong: number; none: number; n: number } {
  const c = { right: 0, wrong: 0, none: 0, n: 0 };
  for (let i = 0; i < writers; i++) {
    const w = makeWriter(lang, seed + i);
    for (let k = 0; k < 50; k++) {
      const got = detectLang(w.write(k));
      c.n++;
      c[got === lang ? 'right' : got === null ? 'none' : 'wrong']++;
    }
  }
  return c;
}

/** The checker's rule against drafts far outside somebody's style, tried on what people write:
 *  how many of a writer's own later messages it would refuse, and of another writer's. */
export function refusals(lang: Lang, train: number, writers = 40, seed = 7000): { own: number; other: number; n: number } {
  const c = { own: 0, other: 0, n: 0 };
  for (let i = 0; i < writers; i++) {
    const me = makeWriter(lang, seed + i);
    const them = makeWriter(lang, seed + ((i + 1) % writers));
    const { v: _v, enough: _enough, ...style } = buildStyleProfile(Array.from({ length: train }, (_, k) => asMessage(me.write(Math.floor(k / DAYS_PER)), k)), 'W');
    for (let k = 0; k < 50; k++) {
      c.n++;
      if (outOfStyle(me.write(200 + k), style)) c.own++;
      if (outOfStyle(them.write(200 + k), style)) c.other++;
    }
  }
  return c;
}
