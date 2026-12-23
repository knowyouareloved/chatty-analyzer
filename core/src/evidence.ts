// buildEvidence: small counts about how THIS person answers, each with its base and an
// interval, and nothing when the chat is too thin or when a difference could be chance.
//
// What is counted. The chat is cut into turns: messages of one person less than four hours
// apart. For each turn of the reader: did an answer come, how fast, how long was it, did it ask
// something back. A turn at the very end of the chat, less than a day before it stops, is left
// out: whether it was answered is not known.
//
// What is claimed. "41 of 60 times" is a count. A comparison ("after questions" against "after
// your other messages") is given only when the two rates differ by more than chance explains,
// allowing for two things that make chance bigger than it looks: messages of one day go
// together (a busy day is busy for all of them), and several comparisons are tried, so one of
// them will look good by luck. How often this still claims something that is not there, and
// how often the intervals hold the true rate, is measured in eval/README.md, "Evidence".
// None of it says WHY: people ask questions at moments when the other is around anyway.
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

const QUESTION = /[?？]|か(?:な)?[。\s]*$/u;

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
  turns.forEach((t, k) => {
    const text = textOf(t);
    const length = cpLength(text);
    if (length > 0) (t.mine ? mineLengths : theirLengths).push(length);
    const before = turns[k - 1];
    const silent = before !== undefined && t.startTs - before.endTs >= DAY;
    const first = messages[t.from] as Message;
    if (silent) restarts.push({ day: first.iso.slice(0, 10), theirs: !t.mine });
    if (!t.mine || length === 0) return;
    const next = turns[k + 1];
    const answered = next !== undefined && !next.mine && next.startTs - t.endTs < DAY;
    if (!answered && end - t.endTs < DAY) return; // too close to the end to know
    const answer = answered ? textOf(next as Turn) : '';
    const last = messages[t.to] as Message;
    raw.push({
      day: last.iso.slice(0, 10), length, question: QUESTION.test(text), emoji: emojiOf(text).length > 0, short: false, evening: Number(last.iso.slice(11, 13)) >= 18,
      minutes: answered ? Math.max(0, ((next as Turn).startTs - t.endTs) / 60_000) : null,
      answerLength: cpLength(answer), answerAsks: QUESTION.test(answer), afterSilence: silent,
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

/** The interval that is shown: Wilson's, on the number of cases the days are worth. */
export function rateInterval(cases: readonly Case[]): [low: number, high: number] {
  const n = cases.length;
  const effect = dayEffect(cases);
  return wilson(cases.filter((c) => c.yes).length / effect, n / effect);
}

/** How many standard errors apart two rates are, days taken as the unit (a day can have cases
 *  on both sides). 0 when it cannot be told. */
export function separation(a: readonly Case[], b: readonly Case[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const rate = (x: readonly Case[]): number => x.filter((c) => c.yes).length / x.length;
  const pa = rate(a);
  const pb = rate(b);
  const days = new Map<string, number>();
  for (const c of a) days.set(c.day, (days.get(c.day) ?? 0) + ((c.yes ? 1 : 0) - pa) / a.length);
  for (const c of b) days.set(c.day, (days.get(c.day) ?? 0) - ((c.yes ? 1 : 0) - pb) / b.length);
  const k = days.size;
  if (k < 2) return 0;
  let clustered = 0;
  for (const d of days.values()) clustered += d * d;
  clustered *= k / (k - 1);
  // Never more certain than independent cases with the pooled rate would allow.
  const pooled = (pa * a.length + pb * b.length) / (a.length + b.length);
  const plain = pooled * (1 - pooled) * (1 / a.length + 1 / b.length);
  const variance = Math.max(clustered, plain);
  return variance === 0 ? 0 : (pa - pb) / Math.sqrt(variance);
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
  const median = medianMinutes(asked.flatMap((a) => (a.minutes === null ? [] : [a.minutes])));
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
    const pool = t.answeredOnly ? asked.filter((a) => a.minutes !== null) : asked;
    const cases = (side: boolean): Case[] => pool.filter((a) => t.split(a) === side).map((a) => ({ day: a.day, yes: t.yes(a) }));
    const a = cases(true);
    const b = cases(false);
    if (a.length < EVIDENCE_MIN_COMPARED || b.length < EVIDENCE_MIN_COMPARED) continue;
    const z = separation(a, b);
    if (Math.abs(z) < Z_COMPARED || Math.abs(count(a) / a.length - count(b) / b.length) < MIN_DIFFERENCE) continue;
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
