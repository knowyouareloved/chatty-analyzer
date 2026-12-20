// Day-first or month-first? A WhatsApp export does not say: 03/04/2024 is 3 April on most
// phones and March 4 on phones set to US English. The whole export votes: a date whose first
// number is above 12 can only be day-first, one whose second number is above 12 can only be
// month-first. When no date proves anything the answer is day-first, the Python default, and
// `decided` is false so the app can ask.
import { pyInt } from './py';

export interface DateOrderVote {
  order: 'dmy' | 'mdy';
  decided: boolean;
  dayFirstVotes: number;
  monthFirstVotes: number;
}

export function voteDateOrder(dates: Iterable<{ a: string; b: string } | null>): DateOrderVote {
  let dayFirstVotes = 0;
  let monthFirstVotes = 0;
  for (const d of dates) {
    if (d === null) continue;
    const a = pyInt(d.a);
    const b = pyInt(d.b);
    if (a > 12 && b >= 1 && b <= 12) dayFirstVotes++;
    else if (b > 12 && a >= 1 && a <= 12) monthFirstVotes++;
  }
  if (monthFirstVotes > dayFirstVotes) return { order: 'mdy', decided: true, dayFirstVotes, monthFirstVotes };
  return { order: 'dmy', decided: dayFirstVotes > monthFirstVotes, dayFirstVotes, monthFirstVotes };
}
