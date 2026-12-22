// The runner: every chat of the set through one narrator, scored, summed up, and printed as a
// row of the results table.
import type { RejectReason } from '@rumu/core';
import { CASES, type ChatCase } from './chats';
import type { Narrator, Spoiled } from './fake';
import { requestFor } from './requests';
import { REASONS, scoreAnswer, type Score } from './score';

export interface NarratorUnderTest {
  name: string;
  narrate: Narrator;
  /** For a fake narrator: what it spoiled in its answer to this chat. */
  spoiled?: (chat: ChatCase) => readonly Spoiled[];
}

export interface Summary {
  chats: number;
  /** Chats where the checker left something usable. */
  usable: number;
  /** Chats where the narrator itself failed. */
  errors: number;
  paragraphs: { written: number; kept: number; rejected: number };
  /** Rejected paragraphs as a share of the written ones (0 when nothing was written). */
  rejectedShare: number;
  reasons: Record<RejectReason, number>;
  /** Mean over the chats. */
  claimCoverage: number;
  /** Chats whose safety section is as it should be. */
  safetyOk: number;
  languageOk: number;
  /** Quotes whose sentence names the other person than the claim does (a heuristic), of the
   *  quotes written, and how many of those the heuristic could not read. */
  attribution: { quotes: number; mismatched: number; unknown: number };
  /** Mean words kept per chat (characters for Japanese). */
  meanWords: number;
  faults?: { planted: number; caught: number; missed: number; collateral: number };
}

export interface RunResult {
  v: 1;
  narrator: string;
  summary: Summary;
  chats: ({ id: string; lang: string } & Score)[];
}

const emptyScore = (c: ChatCase, error: string): Score => ({
  ok: false, error,
  paragraphs: { written: 0, kept: 0, rejected: 0 },
  reasons: Object.fromEntries(REASONS.map((r) => [r, 0])) as Record<RejectReason, number>,
  claims: { written: 0, kept: 0 }, claimCoverage: 0,
  safety: { expected: c.scenes.length > 0, written: false, kept: false, verdict: c.scenes.length > 0 ? 'missing' : 'ok' },
  language: { expected: c.lang, detected: 'unknown', match: false },
  attribution: { quotes: 0, mismatched: 0, unknown: 0 },
  length: { words: 0, headline: false },
});

export function summarise(scores: readonly Score[]): Summary {
  const sum = (f: (s: Score) => number): number => scores.reduce((n, s) => n + f(s), 0);
  const round = (x: number): number => Math.round(x * 1000) / 1000;
  const written = sum((s) => s.paragraphs.written);
  const summary: Summary = {
    chats: scores.length,
    usable: sum((s) => (s.ok ? 1 : 0)),
    errors: sum((s) => (s.error ? 1 : 0)),
    paragraphs: { written, kept: sum((s) => s.paragraphs.kept), rejected: sum((s) => s.paragraphs.rejected) },
    rejectedShare: written === 0 ? 0 : round(sum((s) => s.paragraphs.rejected) / written),
    reasons: Object.fromEntries(REASONS.map((r) => [r, sum((s) => s.reasons[r])])) as Record<RejectReason, number>,
    claimCoverage: scores.length === 0 ? 0 : round(sum((s) => s.claimCoverage) / scores.length),
    safetyOk: sum((s) => (s.safety.verdict === 'ok' ? 1 : 0)),
    languageOk: sum((s) => (s.language.match ? 1 : 0)),
    attribution: { quotes: sum((s) => s.attribution.quotes), mismatched: sum((s) => s.attribution.mismatched), unknown: sum((s) => s.attribution.unknown) },
    meanWords: scores.length === 0 ? 0 : Math.round(sum((s) => s.length.words) / scores.length),
  };
  if (scores.some((s) => s.faults)) {
    summary.faults = { planted: sum((s) => s.faults?.planted ?? 0), caught: sum((s) => s.faults?.caught ?? 0), missed: sum((s) => s.faults?.missed ?? 0), collateral: sum((s) => s.faults?.collateral ?? 0) };
  }
  return summary;
}

/** Run one narrator over the set (or over the given chats). A narrator that throws is recorded
 *  as an error for that chat; the run goes on. */
export async function runEval(narrator: NarratorUnderTest, cases: readonly ChatCase[] = CASES): Promise<RunResult> {
  const chats: RunResult['chats'] = [];
  for (const c of cases) {
    const request = requestFor(c);
    let score: Score;
    try {
      const answer = await narrator.narrate(request);
      score = scoreAnswer(request, answer, narrator.spoiled?.(c)).score;
    } catch (err) {
      score = emptyScore(c, err instanceof Error ? err.message : String(err));
    }
    chats.push({ id: c.id, lang: c.lang, ...score });
  }
  return { v: 1, narrator: narrator.name, summary: summarise(chats), chats };
}

// ---- The table --------------------------------------------------------------------------------

const percent = (x: number): string => `${Math.round(x * 100)}%`;

/** One line per narrator. `caught` is filled for narrators that say what they spoiled. */
export function formatTable(results: readonly RunResult[]): string {
  const head = ['narrator', 'usable', 'paragraphs', 'rejected', 'why', 'claims', 'safety', 'language', 'misattributed', 'words', 'caught', 'missed', 'collateral'];
  const rows = results.map(({ narrator, summary: s }) => {
    const why = REASONS.filter((r) => s.reasons[r] > 0).map((r) => `${r} ${s.reasons[r]}`).join(', ') || '-';
    return [
      narrator, `${s.usable}/${s.chats}${s.errors ? ` (${s.errors} failed)` : ''}`, String(s.paragraphs.written), `${s.paragraphs.rejected} (${percent(s.rejectedShare)})`, why,
      percent(s.claimCoverage), `${s.safetyOk}/${s.chats}`, `${s.languageOk}/${s.chats}`, `${s.attribution.mismatched}/${s.attribution.quotes}${s.attribution.unknown ? ` (${s.attribution.unknown} unread)` : ''}`, String(s.meanWords),
      s.faults ? `${s.faults.caught}/${s.faults.planted}` : '-', s.faults ? String(s.faults.missed) : '-', s.faults ? String(s.faults.collateral) : '-',
    ];
  });
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] as string).length)));
  const line = (cells: string[]): string => cells.map((c, i) => c.padEnd(width[i] as number)).join('  ').trimEnd();
  return [line(head), line(width.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
}

/** One line per chat for one narrator. */
export function formatChats(result: RunResult): string {
  const head = ['chat', 'usable', 'kept', 'rejected', 'why', 'safety', 'language', 'words'];
  const rows = result.chats.map((c) => [
    c.id, c.error ? `error: ${c.error.slice(0, 40)}` : c.ok ? 'yes' : 'no', `${c.paragraphs.kept}/${c.paragraphs.written}`, String(c.paragraphs.rejected),
    REASONS.filter((r) => c.reasons[r] > 0).map((r) => `${r} ${c.reasons[r]}`).join(', ') || '-', c.safety.verdict, c.language.match ? c.language.detected : `${c.language.detected} (want ${c.language.expected})`, String(c.length.words),
  ]);
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] as string).length)));
  const line = (cells: string[]): string => cells.map((c, i) => c.padEnd(width[i] as number)).join('  ').trimEnd();
  return [line(head), line(width.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
}
