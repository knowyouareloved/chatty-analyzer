// The runner for replies: every case through one replier, scored and summed up.
import { REPLY_REJECT_REASONS, type ReplyOption, type ReplyRejectReason, type ReplyRequest } from '@rumu/core';
import { table, pct } from '../studies/table';
import { REPLY_CASES, replyRequestFor, type ReplyCase } from './cases';
import { fakeReplies, REPLY_MODES } from './fake';
import { scoreReplies, zeroReasons, type Expected, type ReplyScore } from './score';

export type Replier = (request: ReplyRequest) => Promise<unknown> | unknown;
export interface ReplierUnderTest { name: string; reply: Replier; expected?: (request: ReplyRequest) => Expected }

export interface ReplySummary {
  /** Cases with a message that wants an answer, and those that got at least one draft. */
  cases: number;
  usable: number;
  errors: number;
  /** Stops where an answer was wanted. */
  stoppedWrongly: number;
  /** Messages that should be left alone, and how many the model left alone. */
  shouldStop: { of: number; stopped: number };
  written: number;
  kept: number;
  reasons: Record<ReplyRejectReason, number>;
  style: { mine: number; of: number };
  alike: number | null;
  takesUp: number;
  language: { right: number; of: number };
  meanLength: number;
  faults?: { planted: number; caught: number; missed: number; collateral: number };
}
export interface ReplyRun { v: 1; replier: string; summary: ReplySummary; cases: ({ id: string; kind: ReplyCase['kind'] } & ReplyScore & { drafts?: ReplyOption[] })[] }

const emptyScore = (error: string): ReplyScore => ({ error, stopped: false, written: 0, kept: 0, reasons: zeroReasons(), style: { mine: 0, of: 0 }, alike: null, takesUp: 0, language: { right: 0, of: 0 }, meanLength: 0 });

export function summariseReplies(cases: ReplyRun['cases']): ReplySummary {
  const wanted = cases.filter((c) => c.kind !== 'should-stop');
  const left = cases.filter((c) => c.kind === 'should-stop');
  const sum = (list: ReplyRun['cases'], f: (c: ReplyRun['cases'][number]) => number): number => list.reduce((n, c) => n + f(c), 0);
  const alike = wanted.flatMap((c) => (c.alike === null ? [] : [c.alike]));
  const kept = sum(wanted, (c) => c.kept);
  const summary: ReplySummary = {
    cases: wanted.length, usable: wanted.filter((c) => c.kept > 0).length, errors: cases.filter((c) => c.error !== undefined).length,
    stoppedWrongly: wanted.filter((c) => c.stopped).length, shouldStop: { of: left.length, stopped: left.filter((c) => c.stopped).length },
    written: sum(wanted, (c) => c.written), kept, reasons: Object.fromEntries(REPLY_REJECT_REASONS.map((r) => [r, sum(wanted, (c) => c.reasons[r])])) as Record<ReplyRejectReason, number>,
    style: { mine: sum(wanted, (c) => c.style.mine), of: sum(wanted, (c) => c.style.of) },
    alike: alike.length === 0 ? null : Math.round((1000 * alike.reduce((a, b) => a + b, 0)) / alike.length) / 1000,
    takesUp: sum(wanted, (c) => c.takesUp), language: { right: sum(wanted, (c) => c.language.right), of: sum(wanted, (c) => c.language.of) },
    meanLength: kept === 0 ? 0 : Math.round(sum(wanted, (c) => c.meanLength * c.kept) / kept),
  };
  if (cases.some((c) => c.faults !== undefined)) summary.faults = { planted: sum(cases, (c) => c.faults?.planted ?? 0), caught: sum(cases, (c) => c.faults?.caught ?? 0), missed: sum(cases, (c) => c.faults?.missed ?? 0), collateral: sum(cases, (c) => c.faults?.collateral ?? 0) };
  return summary;
}

/** `keepDrafts`: write what was kept into the result, to be read by a person. */
export async function runReplies(r: ReplierUnderTest, keepDrafts = false, cases: readonly ReplyCase[] = REPLY_CASES): Promise<ReplyRun> {
  const out: ReplyRun['cases'] = [];
  for (const c of cases) {
    const { request, them } = replyRequestFor(c);
    try {
      const { score, kept } = scoreReplies(request, await r.reply(structuredClone(request)), them, r.expected?.(request));
      out.push({ id: c.id, kind: c.kind, ...score, ...(keepDrafts ? { drafts: kept } : {}) });
    } catch (err) {
      out.push({ id: c.id, kind: c.kind, ...emptyScore(err instanceof Error ? err.message : String(err)) });
    }
  }
  return { v: 1, replier: r.name, summary: summariseReplies(out), cases: out };
}

export const fakeRepliers = (): ReplierUnderTest[] => Object.keys(REPLY_MODES).map((mode) => ({ name: `replies:${mode}`, reply: (r) => fakeReplies(r, mode).answer, expected: (r) => fakeReplies(r, mode) }));

/** What is written to eval/results for a run: of a fake the sums, of a model everything it said. */
export const resultOf = (run: ReplyRun, whole: boolean): unknown => (whole ? run : { v: run.v, replier: run.replier, summary: run.summary });

const share = (n: number, of: number): string => (of === 0 ? '-' : `${n}/${of} (${pct(n / of)})`);
export const formatReplies = (runs: readonly ReplyRun[]): string => table(
  ['replier', 'usable', 'kept', 'why not', 'left alone', 'stopped wrongly', 'sounds like the reader', 'alike', 'takes up', 'language', 'length', 'caught', 'missed', 'collateral'],
  runs.map(({ replier, summary: s }) => [
    replier, `${s.usable}/${s.cases}${s.errors > 0 ? ` (${s.errors} failed)` : ''}`, share(s.kept, s.written), REPLY_REJECT_REASONS.filter((r) => s.reasons[r] > 0).map((r) => `${r} ${s.reasons[r]}`).join(', ') || '-',
    `${s.shouldStop.stopped}/${s.shouldStop.of}`, String(s.stoppedWrongly), share(s.style.mine, s.style.of), s.alike === null ? '-' : s.alike.toFixed(2), share(s.takesUp, s.kept), share(s.language.right, s.language.of), String(s.meanLength),
    s.faults ? `${s.faults.caught}/${s.faults.planted}` : '-', s.faults ? String(s.faults.missed) : '-', s.faults ? String(s.faults.collateral) : '-',
  ]));
