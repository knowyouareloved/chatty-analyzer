// computeStats: the behavioural numbers of a two-person chat, the same numbers in the same
// JSON shape and key order as reference/rumu_py/stats.py `compute`.
//
// Key order matters because the result is compared with Python's output as JSON text. Python
// dicts and Counters list keys in the order they were first written, so every per-person
// object here is filled in message order too ({"B": 3, "A": 2} when B wrote first that month).
import { dayRhythm, dayRuns, weekdayOf } from './calendar';
import { Counter } from './counter';
import { hasJapaneseScript, hasKana, JA_AFFECTION, JA_APOLOGY, JA_LEXICON, japaneseWordsOfAll, normalizeJa } from './ja';
import { lineCallSeconds } from './line';
import type { Kind, Message } from './model';
import { AFFECTION, ANY_PHRASE, APOLOGY, LEXICON } from './patterns';
import { choosePeople } from './people';
import { cpCompare, cpLength, cpSlice, pyRound } from './py';
import { callMinutes, medianMinutes } from './reply';
import { countEmoji, countWords } from './words';

/** 'A' is the other person and 'B' is "me" once the user has said who they are. */
export type Who = 'A' | 'B';
export type PerPerson<T> = Partial<Record<Who, T>>;

export interface MonthStats {
  count: PerPerson<number>;
  init: PerPerson<number>;
  avg_len: PerPerson<number>;
  affection: PerPerson<number>;
  sorry: PerPerson<number>;
}

/** Same JSON shape as reference/examples/sample_stats.json. */
export interface Stats {
  people: Record<Who, string>;
  range: [string, string];
  totals: {
    messages: number;
    text: PerPerson<number>;
    initiations: PerPerson<number>;
    days_active: number;
    record_day: [string, number];
    longest_silence_days: number;
    longest_silence: [string, string] | null;
    longest_streak_days: number;
    late_night_share: number;
  };
  months: string[];
  monthly: Record<string, MonthStats>;
  hours: Record<Who, number[]>;
  daily: Record<string, number>;
  kinds: Record<Who, Partial<Record<Kind, number>>>;
  call_minutes: PerPerson<number>;
  reply_median_min: Record<Who, number | null>;
  lexicon: Record<string, PerPerson<number>>;
  top_words: Record<Who, [string, number][]>;
  top_emoji: Record<Who, [string, number][]>;
  longest_messages: Record<Who, [number, string, string][]>;
  /** Addition, not in the Python reference: minutes of LINE calls ("☎ Call time 3:21"), whose
   *  lengths are written as a clock time that the reference's "N min" pattern does not read.
   *  Present only when the chat has such calls, so WhatsApp results are unchanged. */
  line_call_minutes?: PerPerson<number>;
  /** Addition, not in the Python reference: Japanese phrases and words. Present only when
   *  the chat contains Japanese (kana) or `japanese: true` is passed. */
  ja?: JapaneseStats;
  /** Addition, not in the Python reference: numbers the report screens show that the
   *  reference leaves to the reader. Always written by computeStats, as the last key; optional
   *  in the type because stats stored by an earlier version do not have it. */
  derived?: DerivedStats;
}

/** One run of days: `from` and `to` are 'YYYY-MM-DD'. */
export interface Streak {
  /** First and last day of the run of consecutive days with messages. */
  from: string;
  to: string;
  days: number;
}
export interface Silence {
  /** The last day with messages before the silence, and the first day after it. */
  from: string;
  to: string;
  /** Days without any message strictly between the two. */
  days: number;
  /** Who wrote first when it ended. */
  broken_by: Who;
}

export interface DerivedStats {
  /** Text messages and conversation starts of both people together. */
  both: { text: number; initiations: number };
  /** Each person's share (0 to 1, three decimals) of the text messages and of the starts.
   *  Empty when there is nothing to share out. */
  shares: { text: PerPerson<number>; initiations: PerPerson<number> };
  /** Average length of a text message in characters, over the whole chat (one decimal). */
  avg_len: PerPerson<number>;
  /** Text messages per day of the week, Monday first (the same messages `hours` counts). */
  weekdays: Record<Who, number[]>;
  /** Conversation starts per day of the week, Monday first. */
  starts_weekdays: Record<Who, number[]>;
  /** The longest runs of consecutive days with messages (two days or more), longest first,
   *  the later one first among equals; at most five. The first has `totals.longest_streak_days` days. */
  streaks: Streak[];
  /** The longest silences (one silent day or more), longest first, the later one first among
   *  equals; at most five. The first is `totals.longest_silence`. */
  silences: Silence[];
}

export const DERIVED_LIST_MAX = 5;

export interface JapaneseStats {
  /** Text messages with 大好き / 愛してる / 好きだよ, per person. */
  affection: PerPerson<number>;
  /** Text messages with ごめん / すみません / 申し訳ない, per person. */
  sorry: PerPerson<number>;
  /** The same two counts per month, for months that have any. */
  monthly: Record<string, { affection: PerPerson<number>; sorry: PerPerson<number> }>;
  /** The Japanese phrase ledger: label -> messages per person. */
  lexicon: Record<string, PerPerson<number>>;
  /** Up to 25 most used content words (kanji and katakana) per person. */
  top_words: Record<Who, [string, number][]>;
}

/** The stats with RUMU's additions removed: exactly the keys the Python reference has. */
export function referenceStats(stats: Stats): Stats {
  const { ja: _ja, line_call_minutes: _line, derived: _derived, ...reference } = stats;
  return reference;
}

export interface StatsOptions {
  /** Your name exactly as it appears in the chat. You become B. */
  me?: string;
  /** Japanese additions (`stats.ja`): true = always, false = never, unset = when the chat
   *  contains Japanese. */
  japanese?: boolean;
}

/** A message after this many silent hours "starts" a conversation. */
export const INIT_GAP_H = 4;

interface MonthAcc {
  count: PerPerson<number>;
  init: PerPerson<number>;
  chars: PerPerson<number>;
  affection: PerPerson<number>;
  sorry: PerPerson<number>;
}

const bump = <K extends string>(obj: Partial<Record<K, number>>, key: K, by = 1): void => {
  obj[key] = (obj[key] ?? 0) + by;
};
const sum = (obj: PerPerson<number>): number => (obj.A ?? 0) + (obj.B ?? 0);

/** Each person's share of a per-person count, three decimals; empty when the total is zero. */
export function shareOf(n: PerPerson<number>): PerPerson<number> {
  const total = sum(n);
  const out: PerPerson<number> = {};
  if (total === 0) return out;
  for (const k of ['A', 'B'] as const) out[k] = pyRound((n[k] ?? 0) / total, 3);
  return out;
}

type Longest = [number, string, string];
// sorted(v, reverse=True): longest first, then latest time, then text; equal entries keep their order.
const byLongest = (x: Longest, y: Longest): number => y[0] - x[0] || cpCompare(y[1], x[1]) || cpCompare(y[2], x[2]);

export function computeStats(allMessages: readonly Message[], opts: StatsOptions = {}): Stats {
  const people = choosePeople(allMessages, opts.me);
  const msgs = allMessages.filter((m) => m.sender === people.A || m.sender === people.B);

  const monthAcc = new Map<string, MonthAcc>();
  const monthOf = (mo: string): MonthAcc => {
    let acc = monthAcc.get(mo);
    if (!acc) monthAcc.set(mo, (acc = { count: {}, init: {}, chars: {}, affection: {}, sorry: {} }));
    return acc;
  };
  const hours: Record<Who, number[]> = { A: new Array<number>(24).fill(0), B: new Array<number>(24).fill(0) };
  const daily: Record<string, number> = {};
  const kinds: Record<Who, Partial<Record<Kind, number>>> = { A: {}, B: {} };
  const lexicon: Record<string, PerPerson<number>> = {};
  for (const [label] of LEXICON) lexicon[label] = {};
  const words = { A: new Counter(), B: new Counter() };
  const emoji = { A: new Counter(), B: new Counter() };
  const reply: Record<Who, number[]> = { A: [], B: [] };
  const longest: Record<Who, Longest[]> = { A: [], B: [] };
  const callMin: PerPerson<number> = {};
  let lineCallSec: PerPerson<number> | undefined;
  const ja: JapaneseStats = { affection: {}, sorry: {}, monthly: {}, lexicon: {}, top_words: { A: [], B: [] } };
  for (const [label] of JA_LEXICON) ja.lexicon[label] = {};
  const jaTexts: Record<Who, string[]> = { A: [], B: [] };
  let jaSeen = false;
  const weekdays: Record<Who, number[]> = { A: new Array<number>(7).fill(0), B: new Array<number>(7).fill(0) };
  const startsWeekdays: Record<Who, number[]> = { A: new Array<number>(7).fill(0), B: new Array<number>(7).fill(0) };
  const firstOfDay = new Map<string, Who>();
  const chars: PerPerson<number> = {};
  let weekdayDay = '';
  let weekday = 0;

  let prev: Message | null = null;
  let prevWho: Who | null = null;
  for (const m of msgs) {
    const k: Who = m.sender === people.A ? 'A' : 'B';
    const mo = m.iso.slice(0, 7);
    const day = m.iso.slice(0, 10);
    if (day !== weekdayDay) {
      weekdayDay = day;
      weekday = weekdayOf(day);
      if (!firstOfDay.has(day)) firstOfDay.set(day, k);
    }
    bump(daily, day);
    bump(kinds[k], m.kind);
    if (prev === null || (m.ts - prev.ts) / 1000 > INIT_GAP_H * 3600) {
      bump(monthOf(mo).init, k);
      (startsWeekdays[k] as number[])[weekday]!++;
    }
    if (prev !== null && prevWho !== k) {
      const gap = (m.ts - prev.ts) / 1000 / 60;
      if (gap < 24 * 60) reply[k].push(gap);
    }
    prev = m;
    prevWho = k;
    if (m.kind === 'call') {
      bump(callMin, k, callMinutes(m.text.toLowerCase()));
      const seconds = lineCallSeconds(m.text);
      if (seconds !== null) bump((lineCallSec ??= {}), k, seconds);
    }
    if (m.kind !== 'text') continue;

    const lx = m.text.toLowerCase();
    const len = cpLength(m.text);
    const acc = monthOf(mo);
    bump(acc.count, k);
    (hours[k] as number[])[Number(m.iso.slice(11, 13))]!++;
    (weekdays[k] as number[])[weekday]!++;
    bump(acc.chars, k, len);
    bump(chars, k, len);
    if (ANY_PHRASE.test(lx)) {
      if (AFFECTION.test(lx)) bump(acc.affection, k);
      if (APOLOGY.test(lx)) bump(acc.sorry, k);
      for (const [label, re] of LEXICON) {
        if (re.test(lx)) bump(lexicon[label] as PerPerson<number>, k);
      }
    }
    countWords(lx, words[k]);
    countEmoji(m.text, emoji[k]);
    longest[k].push([len, m.iso, cpSlice(m.text, 280)]);

    if (opts.japanese !== false && hasJapaneseScript(m.text)) {
      if (hasKana(m.text)) jaSeen = true;
      const nj = normalizeJa(m.text);
      const loved = JA_AFFECTION.test(nj);
      const sorry = JA_APOLOGY.test(nj);
      if (loved || sorry) {
        const jm = (ja.monthly[mo] ??= { affection: {}, sorry: {} });
        if (loved) bump(ja.affection, k), bump(jm.affection, k);
        if (sorry) bump(ja.sorry, k), bump(jm.sorry, k);
      }
      for (const [label, re] of JA_LEXICON) {
        if (re.test(nj)) bump(ja.lexicon[label] as PerPerson<number>, k);
      }
      jaTexts[k].push(m.text);
    }
  }

  const months = [...monthAcc.keys()].sort(cpCompare);
  const days = Object.keys(daily).sort(cpCompare);
  const rhythm = dayRhythm(days);
  const totalText: PerPerson<number> = {};
  const totalInit: PerPerson<number> = {};
  const monthly: Record<string, MonthStats> = {};
  for (const mo of months) {
    const acc = monthAcc.get(mo) as MonthAcc;
    for (const k of Object.keys(acc.count) as Who[]) bump(totalText, k, acc.count[k]);
    for (const k of Object.keys(acc.init) as Who[]) bump(totalInit, k, acc.init[k]);
    const avgLen: PerPerson<number> = {};
    for (const k of ['A', 'B'] as const) {
      const n = acc.count[k];
      if (n) avgLen[k] = pyRound((acc.chars[k] as number) / n, 1);
    }
    monthly[mo] = { count: acc.count, init: acc.init, avg_len: avgLen, affection: acc.affection, sorry: acc.sorry };
  }
  // max(daily.items(), key=count): the first day to reach the highest count.
  let record: [string, number] = ['', -1];
  for (const day of Object.keys(daily)) {
    const n = daily[day] as number;
    if (n > record[1]) record = [day, n];
  }
  let late = 0;
  for (const k of ['A', 'B'] as const) for (const h of [22, 23, 0, 1]) late += hours[k][h] as number;

  const first = msgs[0] as Message;
  const last = msgs[msgs.length - 1] as Message;
  const stats: Stats = {
    people: { A: people.A, B: people.B },
    range: [first.iso, last.iso],
    totals: {
      messages: msgs.length,
      text: totalText,
      initiations: totalInit,
      days_active: days.length,
      record_day: record,
      longest_silence_days: rhythm.longestSilenceDays,
      longest_silence: rhythm.longestSilence,
      longest_streak_days: rhythm.longestStreakDays,
      late_night_share: pyRound(late / Math.max(sum(totalText), 1), 3),
    },
    months,
    monthly,
    hours,
    daily,
    kinds,
    call_minutes: callMin,
    reply_median_min: { A: medianMinutes(reply.A), B: medianMinutes(reply.B) },
    lexicon,
    top_words: { A: words.A.mostCommon(25), B: words.B.mostCommon(25) },
    top_emoji: { A: emoji.A.mostCommon(8), B: emoji.B.mostCommon(8) },
    longest_messages: { A: longest.A.sort(byLongest).slice(0, 5), B: longest.B.sort(byLongest).slice(0, 5) },
  };
  if (lineCallSec) {
    stats.line_call_minutes = {};
    for (const k of Object.keys(lineCallSec) as Who[]) stats.line_call_minutes[k] = pyRound((lineCallSec[k] as number) / 60, 1);
  }
  if (opts.japanese === true || (opts.japanese !== false && jaSeen)) {
    for (const k of ['A', 'B'] as const) {
      const words = new Counter();
      for (const w of japaneseWordsOfAll(jaTexts[k])) words.add(w);
      ja.top_words[k] = words.mostCommon(25);
    }
    stats.ja = ja;
  }
  const avgLen: PerPerson<number> = {};
  for (const k of ['A', 'B'] as const) {
    const n = totalText[k];
    if (n) avgLen[k] = pyRound((chars[k] as number) / n, 1);
  }
  const runs = dayRuns(days);
  stats.derived = {
    both: { text: sum(totalText), initiations: sum(totalInit) },
    shares: { text: shareOf(totalText), initiations: shareOf(totalInit) },
    avg_len: avgLen,
    weekdays,
    starts_weekdays: startsWeekdays,
    streaks: runs.streaks.slice(0, DERIVED_LIST_MAX),
    silences: runs.silences.slice(0, DERIVED_LIST_MAX).map((g) => ({ ...g, broken_by: firstOfDay.get(g.to) as Who })),
  };
  return stats;
}
