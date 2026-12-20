// buildExcerpts: the slices of a long chat a writer should actually read, the same text as
// reference/chatty_analyzer/excerpts.py `build`.
import type { Message } from './model';
import { cpLength, cpSlice, pyPercent, pyRound } from './py';
import { ANY_FLAG, SAFETY_FLAG_NAMES, raisesFlag } from './safety';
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

export interface ExcerptOptions {
  /** Messages shown around a flagged one (half before, half after). Python default 12. */
  window?: number;
  /** Excerpts shown per safety flag. Python default 6. */
  perFlag?: number;
}

/** The excerpts document (Python `excerpts.build`): safety-relevant moments first, then the
 *  pivot months, the longest messages and the last 300 messages. Text messages of A and B only. */
export function buildExcerpts(messages: readonly Message[], stats: Stats, opts: ExcerptOptions = {}): string {
  const window = opts.window ?? 12;
  const perFlag = opts.perFlag ?? 6;
  const half = Math.floor(window / 2);
  const { A, B } = stats.people;
  const msgs: Message[] = [];
  const who: Who[] = [];
  for (const m of messages) {
    if (m.kind !== 'text' || (m.sender !== A && m.sender !== B)) continue;
    msgs.push(m);
    who.push(m.sender === A ? 'A' : 'B');
  }
  const fmt = (i: number): string => formatLine(msgs[i] as Message, who[i] as Who);
  const lines: string[] = [`# Excerpts for the writer\nA = ${A}, B = ${B}\n`];

  lines.push('## Safety-relevant moments (read these first, handle with care)');
  // Lowercase once, and keep only messages that could raise any flag (most cannot).
  const candidates: [index: number, lower: string][] = [];
  for (let i = 0; i < msgs.length; i++) {
    const lower = (msgs[i] as Message).text.toLowerCase();
    if (ANY_FLAG.test(lower)) candidates.push([i, lower]);
  }
  SAFETY_FLAG_NAMES.forEach((flag, f) => {
    const hits: number[] = [];
    for (const [i, lower] of candidates) if (raisesFlag(f, lower)) hits.push(i);
    if (hits.length === 0) return;
    lines.push(`\n### ${flag} (${hits.length} hits, showing up to ${perFlag})`);
    let shown = 0;
    let last = -1e9;
    for (const i of hits) {
      if (i - last < window || shown >= perFlag) continue;
      const seg: string[] = [];
      for (let j = Math.max(0, i - half); j < Math.min(msgs.length, i + half); j++) seg.push(fmt(j));
      lines.push(seg.join('\n') + '\n---');
      shown++;
      last = i;
    }
  });

  // sorted(seg, key=lambda m: -len(m.text))[:n] then sorted(..., key=time): both sorts are
  // stable, so equal lengths keep chat order and equal times keep the by-length order.
  const length = msgs.map((m) => cpLength(m.text));
  const longestByTime = (indexes: number[], n: number): number[] =>
    indexes.sort((x, y) => (length[y] as number) - (length[x] as number)).slice(0, n)
      .sort((x, y) => (msgs[x] as Message).ts - (msgs[y] as Message).ts);

  lines.push('\n## Pivot months (biggest swings)');
  for (const p of pivots(stats)) {
    lines.push(`\n### ${p.month}  volume ${pyPercent(p.volume_change)}, B's share of starts ${pyPercent(p.b_init_share_change)}`);
    const inMonth: number[] = [];
    for (let i = 0; i < msgs.length; i++) if ((msgs[i] as Message).iso.slice(0, 7) === p.month) inMonth.push(i);
    for (const i of longestByTime(inMonth, 8)) lines.push(fmt(i));
  }

  lines.push('\n## Longest messages overall');
  for (const i of longestByTime(msgs.map((_, i) => i), 12)) lines.push(cpSlice(fmt(i), 1500));

  lines.push('\n## Where they are right now (last 300 messages)');
  for (let i = Math.max(0, msgs.length - 300); i < msgs.length; i++) lines.push(fmt(i));
  return lines.join('\n');
}
