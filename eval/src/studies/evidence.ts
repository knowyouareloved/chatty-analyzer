// Study 2: do the counts of buildEvidence deserve their intervals?
//
// (a) Coverage. A rate is drawn for a pretend person, and from it cases on a number of days.
//     How often does the 95% interval hold the true rate? Two worlds: every case independent,
//     and days that differ (a good day lifts every answer of that day), which is what a chat
//     is like. Methods: Wald (the schoolbook interval, the baseline), Wilson, and Wilson on the
//     number of cases the days are worth (what the product uses).
// (b) False claims. Whole chats in which nothing the reader does changes anything, but where a
//     good day makes them both ask more and answer faster. In how many does buildEvidence, which
//     compares each day with itself, still claim a difference? Compared with the plain
//     two-proportion test at 5% for each claim, days ignored.
// (c) Finds. Chats where questions really do raise the rate of fast answers by a known amount:
//     how often is it claimed?
import { buildEvidence, EVIDENCE_COMPARISONS, type Message } from '@rumu/core';
import { rateInterval, wilson, type Case } from '../../../core/src/evidence';
import { rng, type Rng } from '../rng';

/** A normal draw (Box-Muller). */
const normal = (r: Rng): number => Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next());
const logistic = (x: number): number => 1 / (1 + Math.exp(-x));
const logit = (p: number): number => Math.log(p / (1 - p));

export type IntervalMethod = 'wald' | 'wilson' | 'wilson-days';
export const INTERVAL_METHODS: readonly IntervalMethod[] = ['wald', 'wilson', 'wilson-days'];

const INTERVALS: Record<IntervalMethod, (c: readonly Case[]) => [number, number]> = {
  wald: (c) => { const n = c.length; const p = c.filter((x) => x.yes).length / n; const h = 1.96 * Math.sqrt((p * (1 - p)) / n); return [p - h, p + h]; },
  wilson: (c) => wilson(c.filter((x) => x.yes).length, c.length),
  'wilson-days': rateInterval,
};

/** The mean of logistic(a + s * normal): the true rate over all days when days differ by s. */
function marginal(a: number, s: number): number {
  let sum = 0;
  let weight = 0;
  for (let z = -5; z <= 5; z += 0.05) { const w = Math.exp(-z * z / 2); sum += w * logistic(a + s * z); weight += w; }
  return sum / weight;
}

export interface Coverage { cases: number; perDay: number; daySpread: number; rate: number; held: Record<IntervalMethod, number>; width: Record<IntervalMethod, number> }

export function coverage(cases: number, perDay: number, daySpread: number, rate: number, runs: number, seed: number): Coverage {
  const r = rng(seed);
  const a = logit(rate);
  const truth = marginal(a, daySpread);
  const held = { wald: 0, wilson: 0, 'wilson-days': 0 };
  const width = { wald: 0, wilson: 0, 'wilson-days': 0 };
  for (let k = 0; k < runs; k++) {
    const list: Case[] = [];
    for (let day = 0; list.length < cases; day++) {
      const p = logistic(a + daySpread * normal(r));
      const n = Math.min(cases - list.length, 1 + r.below(2 * perDay - 1));
      for (let i = 0; i < n; i++) list.push({ day: String(day), yes: r.chance(p) });
    }
    for (const m of INTERVAL_METHODS) {
      const [lo, hi] = INTERVALS[m](list);
      if (lo <= truth && truth <= hi) held[m]++;
      width[m] += hi - lo;
    }
  }
  for (const m of INTERVAL_METHODS) { held[m] /= runs; width[m] /= runs; }
  return { cases, perDay, daySpread, rate: truth, held, width };
}

export interface World {
  days: number;
  /** Reader's turns on a day, on average. */
  perDay: number;
  /** How much days differ (standard deviation on the logit scale). 0: not at all. */
  daySpread: number;
  /** Added to the logit of a fast answer when the reader asked something. */
  effect: number;
}

/** A chat whose answers follow known rules: each turn of the reader has traits at random; the
 *  answer is fast with a probability that depends on the day and, if `effect` is not 0, on
 *  whether the reader asked something. Its length and whether it asks back depend on nothing. */
export function world(w: World, seed: number): Message[] {
  const r = rng(seed);
  const out: Message[] = [];
  const say = (ts: number, sender: string, text: string): void => { out.push({ ts, iso: new Date(ts).toISOString().slice(0, 19), sender, text, kind: 'text' }); };
  const start = Date.UTC(2025, 0, 6);
  for (let d = 0; d < w.days; d++) {
    const mood = w.daySpread * normal(r);
    // On a good day both write more and ask more: the traits themselves go with the day.
    const asks = logistic(-0.4 + 0.6 * mood);
    let t = start + d * 86_400_000 + (8 * 60 + r.below(120)) * 60_000;
    const n = 1 + r.below(2 * w.perDay - 1);
    for (let i = 0; i < n; i++) {
      const question = r.chance(asks);
      const text = `${r.pick(['home now', 'the train is late again today', 'ok', 'making soup and then some work'])}${r.chance(0.3) ? ' 😂' : ''}${question ? ' you?' : ''}`;
      say(t, 'Me', text);
      const fast = r.chance(logistic(mood + (question ? w.effect : 0)));
      t += (fast ? 1 + r.below(4) : 12 + r.below(90)) * 60_000;
      say(t, 'Them', `${r.pick(['nice', 'same here honestly', 'oh no, that sounds like a long day'])}${r.chance(0.25) ? ' and you?' : ''}`);
      t += (5 + r.below(100)) * 60_000;
    }
  }
  return out;
}

/** The plain way: each comparison by itself, every case independent, 5% each. */
function plainClaims(messages: readonly Message[]): number {
  // The same cases as the product, read from the chat it is given: one exchange per turn.
  const asked: { question: boolean; emoji: boolean; short: boolean; evening: boolean; fast: boolean }[] = [];
  const lengths: number[] = [];
  const gaps: number[] = [];
  for (let i = 0; i + 1 < messages.length; i += 2) { lengths.push((messages[i] as Message).text.length); gaps.push(((messages[i + 1] as Message).ts - (messages[i] as Message).ts) / 60_000); }
  const mid = (x: number[]): number => [...x].sort((a, b) => a - b)[x.length >> 1] as number;
  const ml = mid(lengths);
  const mg = mid(gaps);
  for (let i = 0; i + 1 < messages.length; i += 2) {
    const m = messages[i] as Message;
    asked.push({ question: m.text.includes('?'), emoji: m.text.includes('😂'), short: m.text.length <= ml, evening: Number(m.iso.slice(11, 13)) >= 18, fast: (gaps[i / 2] as number) <= mg });
  }
  let claims = 0;
  for (const k of ['question', 'emoji', 'short', 'evening'] as const) {
    const a = asked.filter((x) => x[k]);
    const b = asked.filter((x) => !x[k]);
    if (a.length < 20 || b.length < 20) continue;
    const pa = a.filter((x) => x.fast).length / a.length;
    const pb = b.filter((x) => x.fast).length / b.length;
    const p = asked.filter((x) => x.fast).length / asked.length;
    if (Math.abs(pa - pb) / Math.sqrt(p * (1 - p) * (1 / a.length + 1 / b.length)) > 1.96) claims++;
  }
  return claims;
}

export interface Claims { chats: number; withClaim: number; plain: number; found: number }

/** Over many chats: how many got any comparison, how many the plain way would give one, and
 *  how many got the comparison about fast answers after questions. */
export function claims(w: World, chats: number, seed: number): Claims {
  const out: Claims = { chats, withClaim: 0, plain: 0, found: 0 };
  for (let i = 0; i < chats; i++) {
    const m = world(w, seed + i);
    const e = buildEvidence(m, 'Me').filter((x) => (EVIDENCE_COMPARISONS as readonly string[]).includes(x.claim));
    if (e.length > 0) out.withClaim++;
    if (e.some((x) => x.claim === 'fast-after-question' && x.n / x.of > (x.rest as { n: number; of: number }).n / (x.rest as { n: number; of: number }).of)) out.found++;
    if (plainClaims(m) > 0) out.plain++;
  }
  return out;
}
