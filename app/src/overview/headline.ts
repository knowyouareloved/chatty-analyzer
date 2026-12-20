import type { Stats, Who } from '../core';
import { THEM, YOU } from '../charts/series';

// The headline numbers of the overview, read straight from the core's Stats. The only
// arithmetic here is adding a person's message kinds together and turning two counts into a
// share; everything else is a number the core (and the Python reference) already defined.

export interface Headline {
  themName: string;
  /** Every message of both people, whatever its kind. */
  messages: number;
  /** Messages by each person, whatever their kind. They add up to `messages`. */
  youMessages: number;
  themMessages: number;
  /** Your share of all messages, 0..100, whole percent; "them" is the rest. */
  youShare: number;
  themShare: number;
  daysActive: number;
  longestStreakDays: number;
  longestSilenceDays: number;
  /** Median minutes each takes to reply; null when there are not enough replies to say. */
  youReplyMin: number | null;
  themReplyMin: number | null;
  /** Conversations each started (first message after a silence of four hours or more). */
  youStarts: number;
  themStarts: number;
  /** The day with the most messages, 'YYYY-MM-DD', and how many. */
  recordDay: string;
  recordCount: number;
  /** Share of text messages sent between 22:00 and 02:00, 0..1. */
  lateNightShare: number;
  /** First and last message, 'YYYY-MM-DDTHH:MM:SS'. */
  from: string;
  to: string;
}

function messagesBy(stats: Stats, who: Who): number {
  let sum = 0;
  for (const count of Object.values(stats.kinds[who] ?? {})) sum += count ?? 0;
  return sum;
}

export function headline(stats: Stats): Headline {
  const youMessages = messagesBy(stats, YOU);
  const themMessages = messagesBy(stats, THEM);
  const both = youMessages + themMessages;
  const youShare = both > 0 ? Math.round((youMessages / both) * 100) : 0;
  return {
    themName: stats.people[THEM],
    messages: stats.totals.messages,
    youMessages,
    themMessages,
    youShare,
    themShare: both > 0 ? 100 - youShare : 0,
    daysActive: stats.totals.days_active,
    longestStreakDays: stats.totals.longest_streak_days,
    longestSilenceDays: stats.totals.longest_silence_days,
    youReplyMin: stats.reply_median_min[YOU] ?? null,
    themReplyMin: stats.reply_median_min[THEM] ?? null,
    youStarts: stats.totals.initiations[YOU] ?? 0,
    themStarts: stats.totals.initiations[THEM] ?? 0,
    recordDay: stats.totals.record_day[0],
    recordCount: stats.totals.record_day[1],
    lateNightShare: stats.totals.late_night_share,
    from: stats.range[0],
    to: stats.range[1],
  };
}
