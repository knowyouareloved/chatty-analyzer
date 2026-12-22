import type { Stats, Who } from '../core';
import { THEM, YOU } from '../charts/series';

// What the "words" screen shows: top words and emoji, the longest messages, and calls.

export interface Ranked {
  item: string;
  count: number;
}

const ranked = (pairs: readonly [string, number][] | undefined, limit: number): Ranked[] =>
  (pairs ?? []).slice(0, limit).map(([item, count]) => ({ item, count }));

export interface TwoLists {
  you: Ranked[];
  them: Ranked[];
}

/** A word has to be used this often to be listed: in a chat of a few lines every word has
 *  been said once, and a list of all of them under "most used" says nothing true. */
export const WORD_MIN_COUNT = 2;

/** Each person's most used words, in the core's order. Japanese content words follow the rest. */
export function topWords(stats: Stats, limit = 10): TwoLists {
  const often = (pairs: readonly [string, number][] | undefined) => ranked(pairs, limit).filter((w) => w.count >= WORD_MIN_COUNT);
  const of = (who: Who) => [...often(stats.top_words[who]), ...often(stats.ja?.top_words[who])];
  return { you: of(YOU), them: of(THEM) };
}

/** Each person's most used emoji, in the core's order. */
export function topEmoji(stats: Stats, limit = 8): TwoLists {
  return { you: ranked(stats.top_emoji[YOU], limit), them: ranked(stats.top_emoji[THEM], limit) };
}

export interface LongMessage {
  /** Length in characters, as the core counted it. */
  length: number;
  iso: string;
  text: string;
}

/** Each person's longest messages, longest first. */
export function longestMessages(stats: Stats, limit = 5): { you: LongMessage[]; them: LongMessage[] } {
  const of = (who: Who) =>
    (stats.longest_messages[who] ?? []).slice(0, limit).map(([length, iso, text]) => ({ length, iso, text }));
  return { you: of(YOU), them: of(THEM) };
}

export interface Calls {
  /** Calls each person placed (messages of kind `call`). */
  you: number;
  them: number;
  /** Minutes on calls each person placed: WhatsApp's "N min" lines plus LINE's call times. */
  youMinutes: number;
  themMinutes: number;
}

/** Calls and their minutes, or null for a chat with no calls at all. */
export function calls(stats: Stats): Calls | null {
  const count = (who: Who) => stats.kinds[who]?.call ?? 0;
  const minutes = (who: Who) => (stats.call_minutes[who] ?? 0) + (stats.line_call_minutes?.[who] ?? 0);
  const out = { you: count(YOU), them: count(THEM), youMinutes: minutes(YOU), themMinutes: minutes(THEM) };
  return out.you + out.them + out.youMinutes + out.themMinutes > 0 ? out : null;
}
