// The core's public API as written in the section-1 contract. The app is typed against this
// file until stream CORE lands `@rumu/core`; after that `core.ts` re-exports the real package
// and this file stays only as the compile-time check that the two still agree.

export type Kind = 'text' | 'media' | 'call' | 'deleted' | 'system';

export interface Message {
  /** Wall-clock time as if UTC, in ms. There are no time zones anywhere. */
  ts: number;
  /** 'YYYY-MM-DDTHH:MM:SS', as Python's isoformat(). */
  iso: string;
  sender: string;
  text: string;
  kind: Kind;
}

export type ChatSource = 'whatsapp-ios' | 'whatsapp-android' | 'line';
export type DateOrder = 'dmy' | 'mdy' | 'ymd';

export interface ParseResult {
  messages: Message[];
  source: ChatSource;
  dateOrder: DateOrder;
  dateOrderDecided: boolean;
  linesRead: number;
  linesUnparsed: number;
}

export interface Participant {
  name: string;
  count: number;
}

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
}

export interface SafetyFlag {
  flag: string;
  count: number;
  firstIso: string;
  lastIso: string;
}

/** The functions the app calls. The worker pipeline takes this as a parameter so tests can
 *  pass a stand-in and the real core is bound in exactly one place. */
export interface CoreApi {
  parseChat(text: string, opts?: { dateOrder?: 'dmy' | 'mdy' }): ParseResult;
  readExport(bytes: Uint8Array, fileName: string): { text: string; entryName: string };
  participants(messages: Message[]): Participant[];
  computeStats(messages: Message[], opts?: { me?: string }): Stats;
  findSafetyFlags(messages: Message[]): SafetyFlag[];
}
