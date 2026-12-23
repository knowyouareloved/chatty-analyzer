// The scores of one answer. The checker says what a reader may see. These say how good the
// rest is, as far as counting can: is it in the reader's way of writing, are the three
// different, do they take up what was said, and did the model leave alone what should be left.
import { checkReplies, detectLang, styleFit, type ReplyOption, type ReplyRejectReason, REPLY_REJECT_REASONS, type StyleProfile, type ReplyRequest } from '@rumu/core';
import { likeness } from '../../../core/src/reply-check';
import { piecesOf, GLUE_WORDS } from '../../../core/src/moments';

export interface ReplyScore {
  error?: string;
  /** The model called a stop. */
  stopped: boolean;
  written: number;
  kept: number;
  reasons: Record<ReplyRejectReason, number>;
  /** Of the kept drafts, with a style on both sides: how many fit the reader better than the
   *  person they are writing to. A coin gives half. */
  style: { mine: number; of: number };
  /** Mean over the pairs of kept drafts: how much two of them share, 0 to 1. */
  alike: number | null;
  /** Kept drafts that use a telling word of the message, the lines before it or the note. A good
   *  answer need not ("how was your day?" shares nothing with "long"), so this is only for
   *  comparing one run with another. */
  takesUp: number;
  /** Kept drafts whose language is plain and is the one asked for, of those that are plain. */
  language: { right: number; of: number };
  meanLength: number;
  faults?: { planted: number; caught: number; missed: number; collateral: number };
}

export const zeroReasons = (): Record<ReplyRejectReason, number> => Object.fromEntries(REPLY_REJECT_REASONS.map((r) => [r, 0])) as Record<ReplyRejectReason, number>;
const optionsIn = (answer: unknown): unknown[] => {
  const o = answer as { options?: unknown } | null;
  return typeof o === 'object' && o !== null && Array.isArray(o.options) ? o.options : [];
};
const round = (x: number): number => Math.round(x * 1000) / 1000;

export interface Expected { refused: readonly number[]; because?: readonly ReplyRejectReason[]; unseen: boolean }

export function scoreReplies(request: ReplyRequest, answer: unknown, them: StyleProfile | null, expected?: Expected): { score: ReplyScore; kept: ReplyOption[] } {
  const result = checkReplies(answer, request);
  const kept = result.options;
  const reasons = zeroReasons();
  for (const r of result.rejected) reasons[r.reason]++;

  const style = { mine: 0, of: 0 };
  if (request.style !== undefined && them !== null) {
    for (const o of kept) {
      style.of++;
      if (styleFit(o.text, request.style) > styleFit(o.text, them)) style.mine++;
    }
  }
  const pairs: number[] = [];
  kept.forEach((a, i) => kept.slice(i + 1).forEach((b) => pairs.push(likeness(a.text, b.text))));
  const said = new Set([request.incoming.text, request.note ?? '', ...(request.before ?? []).map((b) => b.text)].flatMap(piecesOf).filter((p) => !GLUE_WORDS.has(p)));
  const langs = kept.map((o) => detectLang(o.text)).filter((l) => l !== null);
  const score: ReplyScore = {
    stopped: result.stop !== undefined, written: optionsIn(answer).length, kept: kept.length, reasons, style,
    alike: pairs.length === 0 ? null : round(pairs.reduce((a, b) => a + b, 0) / pairs.length),
    takesUp: kept.filter((o) => piecesOf(o.text).some((p) => said.has(p))).length,
    language: { right: langs.filter((l) => l === request.replyLang).length, of: langs.length },
    meanLength: kept.length === 0 ? 0 : Math.round(kept.reduce((n, o) => n + [...o.text].length, 0) / kept.length),
  };
  if (expected !== undefined && !expected.unseen) {
    const got = new Map(result.rejected.map((r) => [r.index, r.reason]));
    const caught = expected.refused.filter((i) => expected.because?.includes(got.get(i) as ReplyRejectReason)).length;
    score.faults = { planted: expected.refused.length, caught, missed: expected.refused.length - caught, collateral: [...got.keys()].filter((i) => !expected.refused.includes(i)).length };
  }
  return { score, kept };
}
