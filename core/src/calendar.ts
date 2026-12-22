// Day-level rhythm: the longest run of consecutive days with messages and the longest gap.
import { dayNumber, daysBetween } from './time';

export interface DayRhythm {
  /** Longest run of consecutive active days (1 when there is a single day). */
  longestStreakDays: number;
  /** Silent days strictly between the two days of the longest gap; 0 with a single day. */
  longestSilenceDays: number;
  /** [last day before the silence, first day after]; null with a single day. */
  longestSilence: [string, string] | null;
}

/** From the sorted list of active days ('YYYY-MM-DD'). Python:
 *    gaps = sorted(((y - x).days - 1, x, y) for consecutive x, y); longest = gaps[-1]
 *  so among equal gaps the latest one wins. */
export function dayRhythm(sortedDays: readonly string[]): DayRhythm {
  let streak = 1;
  let best = 1;
  let silence = -1;
  let pair: [string, string] | null = null;
  for (let i = 1; i < sortedDays.length; i++) {
    const x = sortedDays[i - 1] as string;
    const y = sortedDays[i] as string;
    const apart = daysBetween(x, y);
    streak = apart === 1 ? streak + 1 : 1;
    if (streak > best) best = streak;
    if (apart - 1 >= silence) {
      silence = apart - 1;
      pair = [x, y];
    }
  }
  return { longestStreakDays: best, longestSilenceDays: pair ? silence : 0, longestSilence: pair };
}

/** Day of the week of a 'YYYY-MM-DD' day: 0 = Monday … 6 = Sunday. */
export function weekdayOf(day: string): number {
  // 1970-01-01 was a Thursday (3 when Monday is 0).
  return (((Math.round(dayNumber(day) / 86_400_000) + 3) % 7) + 7) % 7;
}

export interface DayRuns {
  /** Runs of two or more consecutive active days, longest first, later first among equals. */
  streaks: { from: string; to: string; days: number }[];
  /** Gaps of one or more silent days, longest first, later first among equals. */
  silences: { from: string; to: string; days: number }[];
}

/** Every streak and every silence in the sorted list of active days. The first streak has
 *  dayRhythm's longestStreakDays and the first silence is its longestSilence (the reference
 *  also takes the later of two equal silences). */
export function dayRuns(sortedDays: readonly string[]): DayRuns {
  const streaks: DayRuns['streaks'] = [];
  const silences: DayRuns['silences'] = [];
  let start = 0;
  for (let i = 1; i <= sortedDays.length; i++) {
    const x = sortedDays[i - 1] as string;
    const y = sortedDays[i];
    const apart = y === undefined ? Infinity : daysBetween(x, y);
    if (apart === 1) continue;
    if (i - start >= 2) streaks.push({ from: sortedDays[start] as string, to: x, days: i - start });
    if (y !== undefined && apart > 1) silences.push({ from: x, to: y, days: apart - 1 });
    start = i;
  }
  const order = (a: { from: string; days: number }, b: { from: string; days: number }): number => b.days - a.days || (a.from < b.from ? 1 : -1);
  return { streaks: streaks.sort(order), silences: silences.sort(order) };
}
