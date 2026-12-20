// buildExcerpts: the slices of a long chat a writer should actually read, the same text as
// reference/chatty_analyzer/excerpts.py `build`.
import type { Message } from './model';
import { pyRound } from './py';
import type { Stats, Who } from './stats';

export interface Pivot {
  month: string;
  volume_change: number;
  b_init_share_change: number;
}

/** Months with the biggest swings in volume or in who starts conversations (Python `pivots`).
 *  Months with fewer than 10 active days are ignored, and so is a change from a month with
 *  fewer than 50 text messages. */
export function pivots(stats: Stats, top = 4): Pivot[] {
  const mon = stats.monthly;
  const days = Object.keys(stats.daily);
  const months = stats.months.filter((m) => days.reduce((n, d) => n + (d.startsWith(m) ? 1 : 0), 0) >= 10);
  const volume = (m: string): number => (mon[m]?.count.A ?? 0) + (mon[m]?.count.B ?? 0);
  const share = (m: string): number => {
    const init = mon[m]?.init ?? {};
    const total = (init.A ?? 0) + (init.B ?? 0);
    return total ? (init.B ?? 0) / total : 0.5;
  };
  const out: Pivot[] = [];
  for (let i = 1; i < months.length; i++) {
    const prev = months[i - 1] as string;
    const cur = months[i] as string;
    const v0 = volume(prev);
    const v1 = volume(cur);
    if (v0 < 50) continue;
    out.push({ month: cur, volume_change: pyRound((v1 - v0) / v0, 2), b_init_share_change: pyRound(share(cur) - share(prev), 2) });
  }
  const weight = (p: Pivot): number => Math.abs(p.volume_change) + 2 * Math.abs(p.b_init_share_change);
  out.sort((x, y) => weight(y) - weight(x));
  return out.slice(0, top);
}

/** One message as a line: "2025-03-01 09:00 A: text", line breaks shown as " / ". */
export function formatLine(m: Message, who: Who): string {
  return `${m.iso.slice(0, 10)} ${m.iso.slice(11, 16)} ${who}: ${m.text.replaceAll('\n', ' / ')}`;
}
