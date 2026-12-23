// buildNarrativeRequest: exactly what would be sent to ask for a narrative, built on the
// device. The consent screen renders this object; the request body is this object.
//
// Excerpts are chosen with the reasoning of buildExcerpts (the reference's excerpts.md): the
// moments around safety flags first (the flagged message as 'safety', its neighbours as
// 'context'), then the months where the chat changed most, the longest
// messages, and where the two are now. Unlike the reference document, which runs to thousands
// of lines, the request is small on purpose: every excerpt is one message the user can read
// before agreeing, so the defaults are 60 messages and 6,000 characters.
import { pivots } from './excerpts';
import { maskPrivate } from './mask';
import type { Message } from './model';
import type { Excerpt, ExcerptWhy, NarrativeLang, NarrativeRequest } from './narrative';
import { cpLength, cpSlice } from './py';
import { cutVisible, visibleText, withoutHidden } from './reading';
import { flagsOfText, SAFETY_FLAG_NAMES } from './safety';
import { buildSentStats } from './sent';
import type { Stats } from './stats';

export interface NarrativeRequestOptions {
  /** The reader's name exactly as it appears in the chat. */
  me: string;
  lang: NarrativeLang;
  /** Send the two real display names. Off, the names are "You" and "Them". */
  sendNames: boolean;
  /** Most excerpts to send. Default 60, never more than 200. */
  maxExcerpts?: number;
  /** Most characters of excerpt text to send, all excerpts together. Default 6,000, never more than 20,000. */
  maxChars?: number;
}

export const DEFAULT_MAX_EXCERPTS = 60;
export const DEFAULT_MAX_CHARS = 6000;
export const HARD_MAX_EXCERPTS = 200;
/** With 200 excerpts this keeps the request body under the backend's 128 KiB limit even when
 *  every character is four bytes long. */
export const HARD_MAX_CHARS = 20_000;
/** One excerpt is cut after this many characters. */
export const EXCERPT_MAX_CHARS = 400;
/** A display name is cut after this many characters. */
export const NAME_MAX_CHARS = 60;

/** Messages shown before and after a flagged one. */
const SAFETY_CONTEXT = 2;
/** Moments shown per safety flag. */
const SAFETY_MOMENTS = 3;
const PIVOT_MONTHS = 4;
const PIVOT_MESSAGES = 4;
const LONGEST = 8;
const RECENT = 30;
/** The share of the excerpts each reason may take before the others have had their turn.
 *  Safety rounds up and the two middle ones round down, so with room for only four messages
 *  two are about safety and two are the latest. */
type Share = Exclude<ExcerptWhy, 'context'>;
const QUOTA: Record<Share, number> = { safety: 0.5, pivot: 0.2, long: 0.1, recent: 1 };
const quotaOf = (why: Share, max: number): number => (why === 'safety' ? Math.ceil(max * QUOTA[why]) : Math.floor(max * QUOTA[why]));
/** A flagged message and the lines around it take from one share. */
const shareOf = (why: ExcerptWhy): Share => (why === 'context' ? 'safety' : why);

const clampInt = (value: unknown, fallback: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(value)));
};

/** A display name as it is sent. Somebody who is not in the contacts is called by their number. */
const sentName = (name: string): string => cutVisible(visibleText(maskPrivate(name)), NAME_MAX_CHARS);

/** The id of the message at this position in the chat. The same chat gives the same ids
 *  whatever the limits are, so a remembered consent and a paragraph's source stay valid. */
export const excerptId = (index: number): string => `m${index}`;

/** Candidates in the order they should be kept when space is short: [message index, why]. */
function candidates(messages: readonly Message[], text: readonly number[], stats: Stats): [number, ExcerptWhy][] {
  const out: [number, ExcerptWhy][] = [];
  const length = new Map<number, number>();
  for (const i of text) length.set(i, cpLength((messages[i] as Message).text));

  // Safety: per flag, moments at least a window apart; the first moment of every flag before
  // the second of any, and the flagged message before its context.
  const window = 2 * SAFETY_CONTEXT + 1;
  const moments: number[][] = SAFETY_FLAG_NAMES.map(() => []);
  const last: number[] = SAFETY_FLAG_NAMES.map(() => -Infinity);
  text.forEach((i, pos) => {
    for (const f of flagsOfText((messages[i] as Message).text)) {
      const list = moments[f] as number[];
      if (list.length < SAFETY_MOMENTS && pos - (last[f] as number) >= window) {
        list.push(pos);
        last[f] = pos;
      }
    }
  });
  for (let round = 0; round < SAFETY_MOMENTS; round++) {
    for (const list of moments) {
      const pos = list[round];
      if (pos === undefined) continue;
      out.push([text[pos] as number, 'safety']);
      // A neighbour is "safety" only when it raises a flag itself. Otherwise it is context:
      // the reader of the consent screen must not be told a harmless line is a serious one.
      const around = (i: number): [number, ExcerptWhy] => [i, flagsOfText((messages[i] as Message).text).length > 0 ? 'safety' : 'context'];
      for (let d = 1; d <= SAFETY_CONTEXT; d++) {
        if (pos - d >= 0) out.push(around(text[pos - d] as number));
        if (pos + d < text.length) out.push(around(text[pos + d] as number));
      }
    }
  }

  // Longest first; equal lengths keep chat order (the reference's stable sort).
  const longest = (indexes: number[], n: number): number[] =>
    indexes.sort((x, y) => (length.get(y) as number) - (length.get(x) as number) || x - y).slice(0, n);

  for (const p of pivots(stats, PIVOT_MONTHS)) {
    const inMonth = text.filter((i) => (messages[i] as Message).iso.slice(0, 7) === p.month);
    for (const i of longest(inMonth, PIVOT_MESSAGES)) out.push([i, 'pivot']);
  }
  for (const i of longest([...text], LONGEST)) out.push([i, 'long']);
  for (const i of text.slice(-RECENT).reverse()) out.push([i, 'recent']);
  return out;
}

export function buildNarrativeRequest(messages: readonly Message[], stats: Stats, opts: NarrativeRequestOptions): NarrativeRequest {
  const sent = buildSentStats(messages, stats, opts.me);
  const youName = sent.who.A === 'you' ? stats.people.A : stats.people.B;
  const themName = sent.who.A === 'you' ? stats.people.B : stats.people.A;
  const maxExcerpts = clampInt(opts.maxExcerpts, DEFAULT_MAX_EXCERPTS, HARD_MAX_EXCERPTS);
  const maxChars = clampInt(opts.maxChars, DEFAULT_MAX_CHARS, HARD_MAX_CHARS);

  const text: number[] = [];
  messages.forEach((m, i) => {
    if (m.kind === 'text' && (m.sender === stats.people.A || m.sender === stats.people.B)) text.push(i);
  });

  const chosen = new Map<number, Excerpt>();
  const taken: Record<Share, number> = { safety: 0, pivot: 0, long: 0, recent: 0 };
  let chars = 0;
  const all = candidates(messages, text, stats);
  // First pass with the quotas, second pass fills whatever room is left.
  for (const quota of [true, false]) {
    for (const [i, why] of all) {
      if (chosen.size >= maxExcerpts) break;
      if (chosen.has(i) || (quota && taken[shareOf(why)] >= quotaOf(shareOf(why), maxExcerpts))) continue;
      const m = messages[i] as Message;
      const masked = withoutHidden(cpSlice(maskPrivate(m.text), EXCERPT_MAX_CHARS));
      const n = cpLength(masked);
      if (masked.trim() === '' || chars + n > maxChars) continue;
      chosen.set(i, { id: excerptId(i), iso: m.iso, sender: m.sender === youName ? 'you' : 'them', text: masked, why });
      taken[shareOf(why)]++;
      chars += n;
    }
  }

  return {
    v: 1,
    lang: opts.lang,
    names: opts.sendNames
      ? { you: sentName(youName) || 'You', them: sentName(themName) || 'Them' }
      : { you: 'You', them: 'Them' },
    stats: sent,
    excerpts: [...chosen.keys()].sort((x, y) => x - y).map((i) => chosen.get(i) as Excerpt),
  };
}
