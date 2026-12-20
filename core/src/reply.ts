// Reply times and call lengths.
import { pyInt, pyRound } from './py';
import { pySource } from './pyre';

/** Python's statistics.median, rounded to one decimal; null for no values. */
export function medianMinutes(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  return pyRound(median, 1);
}

// Python: re.search(r"(\d+) min", text). The match always begins at the first digit of a run
// of digits, so "not preceded by a digit" changes no result; it stops the engine from
// retrying at every digit of a very long number, which was quadratic.
const MINUTES = new RegExp(`(?<!\\p{Nd})${pySource('(\\d+) min')}`, 'u');
const HOURS = new RegExp(`(?<!\\p{Nd})${pySource('(\\d+) hr')}`, 'u');

/** Minutes of a call from its lowercased text: the first "N min" plus 60 x the first "N hr". */
export function callMinutes(lowerText: string): number {
  const mm = MINUTES.exec(lowerText);
  const hh = HOURS.exec(lowerText);
  return (mm ? pyInt(mm[1] as string) : 0) + 60 * (hh ? pyInt(hh[1] as string) : 0);
}
