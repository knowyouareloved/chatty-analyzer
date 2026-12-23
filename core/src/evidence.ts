// buildEvidence: small counts about how THIS person answers, each with its base and an
// interval, and nothing when the chat is too thin or when a difference could be chance.
//
// What is counted. The chat is cut into turns: messages of one person less than four hours
// apart. For each turn of the reader: did an answer come, how fast, how long was it, did it ask
// something back. A turn at the very end of the chat, less than a day before it stops, is left
// out: whether it was answered is not known.
//
// What is claimed. "41 of 60 times" is a count. A comparison ("after questions" against "after
// your other messages") is given only when it also holds WITHIN days: on a good day both write
// more, ask more and answer faster, so over a whole chat questions and fast answers go
// together even when neither has anything to do with the other. Each day is therefore compared
// with itself (the Mantel-Haenszel test, days as strata), and the level is shared out over the
// comparisons that are tried, because one of six will look good by luck. The intervals count
// messages of one day as the fewer independent cases they are worth. How often this still
// claims something that is not there, and how often the intervals hold the true rate, is
// measured in eval/README.md, "Evidence". None of it says WHY.
import { choosePeople } from './people';
import type { Message } from './model';
import { cpLength, pyRound } from './py';
import { EVIDENCE_COMPARISONS, type Evidence, type EvidenceKey } from './reply-types';
import { medianMinutes } from './reply';
import { INIT_GAP_H } from './stats';
import { emojiOf } from './style';

/** Fewest cases on each side of a comparison, and behind a single count. */
export const EVIDENCE_MIN_COMPARED = 20;
export const EVIDENCE_MIN_COUNTED = 10;
/** A difference smaller than this is not worth a sentence, however certain. */
const MIN_DIFFERENCE = 0.1;
/** Two-sided 5% shared out over the comparisons that are tried (Bonferroni). */
const Z_95 = 1.959964;
const Z_COMPARED = 2.6383; // the normal quantile at 1 - 0.05 / (2 * 6)

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---- Turns ------------------------------------------------------------------------------------

export interface Turn {
  mine: boolean;
  /** First and last message, as positions in the message list. */
  from: number;
  to: number;
  startTs: number;
  endTs: number;
}

/** The chat as turns. Messages of anybody but the two are passed over. */
export function turnsOf(messages: readonly Message[], me: string): Turn[] {
  let people: { A: string; B: string };
  try {
    people = choosePeople(messages, me);
  } catch {
    return [];
  }
  const out: Turn[] = [];
  let open: Turn | undefined;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i] as Message;
    if (m.sender !== people.A && m.sender !== people.B) continue;
    const mine = m.sender === people.B;
    if (open !== undefined && open.mine === mine && m.ts - open.endTs <= INIT_GAP_H * HOUR) {
      open.to = i;
      open.endTs = Math.max(open.endTs, m.ts);
      continue;
    }
    open = { mine, from: i, to: i, startTs: m.ts, endTs: m.ts };
    out.push(open);
  }
  return out;
}

/** A question mark, or a Japanese line that ends in か. Not the か of そっか ("I see"), ばか or いつか,
 *  and not the question mark inside a link. */
const QUESTION = /[?？]|(?:かな|(?:です|ます|でした|ました|ません|でしょう|だろう|の|る|た|い|(?<![そど])う|く|す|ぬ|む|ぐ|ぶ)か)[。\s]*$/mu;
const LINK = /(?:https?:\/\/|www\.)\S+/giu;
const asksSomething = (text: string): boolean => QUESTION.test(text.replace(LINK, ' '));

interface Asked {
  day: string;
  question: boolean;
  emoji: boolean;
  short: boolean;
  evening: boolean;
  /** Minutes until they answered; null when they did not within a day. */
  minutes: number | null;
  /** Length of their answer, and whether it asked something; only when there was one. */
  answerLength: number;
  answerAsks: boolean;
  /** Their answer came before the reader wrote again: only then is it known what it answers. */
  direct: boolean;
  /** The reader wrote first after at least a day without a message from either. */
  afterSilence: boolean;
}

function read(messages: readonly Message[], turns: readonly Turn[]): { asked: Asked[]; restarts: { day: string; theirs: boolean }[]; theirLength: number } {
  const end = turns.at(-1)?.endTs ?? 0;
  const textOf = (t: Turn): string => {
    const sender = (messages[t.from] as Message).sender;
    const parts: string[] = [];
    for (let i = t.from; i <= t.to; i++) {
      const m = messages[i] as Message;
      if (m.sender === sender && m.kind === 'text') parts.push(m.text);
    }
    return parts.join('\n');
  };
  const raw: (Asked & { length: number })[] = [];
  const restarts: { day: string; theirs: boolean }[] = [];
  const mineLengths: number[] = [];
  const theirLengths: number[] = [];
  /** For each turn the next one of theirs. */
  const theirNext: (Turn | undefined)[] = [];
  for (let k = turns.length - 1, next: Turn | undefined; k >= 0; k--) {
    theirNext[k] = next;
    if (!(turns[k] as Turn).mine) next = turns[k];
  }
  turns.forEach((t, k) => {
    const text = textOf(t);
    const length = cpLength(text);
    if (length > 0) (t.mine ? mineLengths : theirLengths).push(length);
    const before = turns[k - 1];
    const silent = before !== undefined && t.startTs - before.endTs >= DAY;
    const first = messages[t.from] as Message;
    if (silent) restarts.push({ day: first.iso.slice(0, 10), theirs: !t.mine });
    if (!t.mine || length === 0) return;
    // Their next turn, even when the reader wrote again in between: "answered within a day" is
    // about the clock, not about who had the last word meanwhile.
    const next = theirNext[k];
    const answered = next !== undefined && next.startTs - t.endTs < DAY;
    if (!answered && end - t.endTs < DAY) return; // too close to the end to know
    const answer = answered && turns[k + 1] === next ? textOf(next as Turn) : '';
    const last = messages[t.to] as Message;
    raw.push({
      day: last.iso.slice(0, 10), length, question: asksSomething(text), emoji: emojiOf(text).length > 0, short: false, evening: Number(last.iso.slice(11, 13)) >= 18,
      minutes: answered ? Math.max(0, ((next as Turn).startTs - t.endTs) / 60_000) : null,
      answerLength: cpLength(answer), answerAsks: asksSomething(answer), direct: answered && turns[k + 1] === next, afterSilence: silent,
    });
  });
  const middle = medianMinutes(mineLengths) ?? 0;
  return { asked: raw.map(({ length, ...a }) => ({ ...a, short: length <= middle })), restarts, theirLength: medianMinutes(theirLengths) ?? 0 };
}

// ---- Rates, with days as the unit --------------------------------------------------------------

/** One case: did it happen, and on which day. */
export interface Case {
  day: string;
  yes: boolean;
}

/** Wilson's score interval for a rate, for `of` independent cases (`of` may be a fraction). */
export function wilson(n: number, of: number, z = Z_95): [low: number, high: number] {
  if (of <= 0) return [0, 1];
  const p = n / of;
  const z2 = z * z;
  const mid = (p + z2 / (2 * of)) / (1 + z2 / of);
  const half = (z / (1 + z2 / of)) * Math.sqrt((p * (1 - p)) / of + z2 / (4 * of * of));
  return [n <= 0 ? 0 : Math.max(0, mid - half), n >= of ? 1 : Math.min(1, mid + half)];
}

/** How many times more the rate varies from day to day than independent cases would (the
 *  design effect), never less than 1. */
export function dayEffect(cases: readonly Case[]): number {
  const n = cases.length;
  const days = new Map<string, { n: number; yes: number }>();
  let yes = 0;
  for (const c of cases) {
    const d = days.get(c.day) ?? { n: 0, yes: 0 };
    d.n++;
    if (c.yes) d.yes++, yes++;
    days.set(c.day, d);
  }
  const p = yes / n;
  const k = days.size;
  if (n === 0 || k < 2 || p === 0 || p === 1) return 1;
  let s = 0;
  for (const d of days.values()) s += (d.yes - p * d.n) ** 2;
  return Math.max(1, ((k / (k - 1)) * s) / (n * p * (1 - p)));
}

/** Two-sided 95% quantile of Student's t: with few days, how much days differ is itself only
 *  roughly known, and the interval has to pay for that. */
export function t95(df: number): number {
  if (df < 1) return 12.706;
  if (df <= 5) return [12.706, 4.303, 3.182, 2.776, 2.571][Math.floor(df) - 1] as number;
  const z = Z_95;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

/** The interval that is shown: Wilson's, on the number of cases the days are worth. */
export function rateInterval(cases: readonly Case[]): [low: number, high: number] {
  const n = cases.length;
  const effect = dayEffect(cases);
  return wilson(cases.filter((c) => c.yes).length / effect, n / effect, t95(new Set(cases.map((c) => c.day)).size - 1));
}

/** How far apart two rates are when every day is compared only with itself, in standard errors
 *  (Mantel-Haenszel, no correction). Days with cases on one side only say nothing. 0 when no
 *  day can be compared. */
export function withinDays(a: readonly Case[], b: readonly Case[]): number {
  const days = new Map<string, { a: number; b: number; ya: number; yb: number }>();
  const at = (day: string): { a: number; b: number; ya: number; yb: number } => {
    let d = days.get(day);
    if (d === undefined) days.set(day, (d = { a: 0, b: 0, ya: 0, yb: 0 }));
    return d;
  };
  for (const c of a) { const d = at(c.day); d.a++; if (c.yes) d.ya++; }
  for (const c of b) { const d = at(c.day); d.b++; if (c.yes) d.yb++; }
  let sum = 0;
  let variance = 0;
  for (const d of days.values()) {
    const n = d.a + d.b;
    if (d.a === 0 || d.b === 0) continue;
    const yes = d.ya + d.yb;
    sum += d.ya - (d.a * yes) / n;
    variance += (d.a * d.b * yes * (n - yes)) / (n * n * (n - 1));
  }
  return variance === 0 ? 0 : sum / Math.sqrt(variance);
}

// ---- The claims ---------------------------------------------------------------------------------

const ROUND_MINUTES = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720];
/** What "fast" means for this person: the round number nearest to their median, by ratio. */
export function fastMinutes(median: number): number {
  let best = ROUND_MINUTES[0] as number;
  const off = (r: number): number => Math.abs(Math.log(Math.max(median, 0.5) / r));
  for (const r of ROUND_MINUTES) if (off(r) < off(best)) best = r;
  return best;
}

const share = (x: number): number => pyRound(x, 3);
const count = (cases: readonly Case[]): number => cases.filter((c) => c.yes).length;

export function buildEvidence(messages: readonly Message[], me: string): Evidence[] {
  const { asked, restarts, theirLength } = read(messages, turnsOf(messages, me));
  const median = medianMinutes(asked.flatMap((a) => (a.minutes === null || !a.direct ? [] : [a.minutes])));
  const minutes = median === null ? 0 : fastMinutes(median);

  type Test = { split: (a: Asked) => boolean; yes: (a: Asked) => boolean; answeredOnly?: boolean; minutes?: true };
  const fast = (a: Asked): boolean => a.minutes !== null && a.minutes <= minutes;
  const tests: Record<(typeof EVIDENCE_COMPARISONS)[number], Test> = {
    'fast-after-question': { split: (a) => a.question, yes: fast, minutes: true },
    'fast-after-emoji': { split: (a) => a.emoji, yes: fast, minutes: true },
    'fast-after-short': { split: (a) => a.short, yes: fast, minutes: true },
    'fast-in-evening': { split: (a) => a.evening, yes: fast, minutes: true },
    'long-after-question': { split: (a) => a.question, yes: (a) => a.answerLength > theirLength, answeredOnly: true },
    'question-after-question': { split: (a) => a.question, yes: (a) => a.answerAsks, answeredOnly: true },
  };
  const compared: { evidence: Evidence; z: number }[] = [];
  for (const claim of EVIDENCE_COMPARISONS) {
    const t = tests[claim];
    const pool = t.answeredOnly ? asked.filter((a) => a.direct) : asked;
    const cases = (side: boolean): Case[] => pool.filter((a) => t.split(a) === side).map((a) => ({ day: a.day, yes: t.yes(a) }));
    const a = cases(true);
    const b = cases(false);
    if (a.length < EVIDENCE_MIN_COMPARED || b.length < EVIDENCE_MIN_COMPARED) continue;
    const z = withinDays(a, b);
    const difference = count(a) / a.length - count(b) / b.length;
    // The two counts are what is shown, so they have to say the same as the test.
    if (Math.abs(z) < Z_COMPARED || Math.abs(difference) < MIN_DIFFERENCE || Math.sign(z) !== Math.sign(difference)) continue;
    const [low, high] = rateInterval(a);
    compared.push({
      z: Math.abs(z),
      evidence: { id: `e:${claim}`, claim, n: count(a), of: a.length, low: share(low), high: share(high), rest: { n: count(b), of: b.length }, ...(t.minutes ? { minutes } : {}) },
    });
  }
  compared.sort((x, y) => y.z - x.z);

  const counted: Evidence[] = [];
  const single = (claim: EvidenceKey, cases: readonly Case[]): void => {
    if (cases.length < EVIDENCE_MIN_COUNTED) return;
    const [low, high] = rateInterval(cases);
    counted.push({ id: `e:${claim}`, claim, n: count(cases), of: cases.length, low: share(low), high: share(high) });
  };
  single('answered-within-day', asked.map((a) => ({ day: a.day, yes: a.minutes !== null })));
  single('answered-after-silence', asked.filter((a) => a.afterSilence).map((a) => ({ day: a.day, yes: a.minutes !== null })));
  single('they-restart', restarts.map((r) => ({ day: r.day, yes: r.theirs })));
  return [...compared.map((c) => c.evidence), ...counted];
}
