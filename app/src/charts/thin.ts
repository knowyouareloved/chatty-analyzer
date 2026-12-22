import type { Stats } from '../core';
import { monthlySeries, THEM, YOU } from './series';

// When a chart is left out (DESIGN-SYSTEM.md, "Report charts", too little data). One rule for
// the overview and the report, so the same chat never gets a chart on one screen and "not
// enough messages" on the other.

/** Fewer text messages than this in the whole chat: no chart of hours, weekdays or shares. */
export const THIN_TEXT_MESSAGES = 50;

/** Fewer months with a text message than this: no chart with one slot per month. */
export const THIN_MONTHS = 3;

/** Too few text messages for a chart that spreads them over hours, weekdays or shares. */
export function tooFewMessages(stats: Stats): boolean {
  return (stats.totals.text[YOU] ?? 0) + (stats.totals.text[THEM] ?? 0) < THIN_TEXT_MESSAGES;
}

/** Too few months with a text message for a chart by month. */
export function tooFewMonths(stats: Stats): boolean {
  return monthlySeries(stats).filter((p) => p.total > 0).length < THIN_MONTHS;
}
