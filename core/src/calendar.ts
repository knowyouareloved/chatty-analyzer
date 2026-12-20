// Day-level rhythm: the longest run of consecutive days with messages and the longest gap.
import { daysBetween } from './time';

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
