// findSimilarMoments: earlier times the other person wrote something like the incoming
// message, with what the reader answered. All on the device: no service, no embeddings.
//
// Each of their turns that got an answer is a document; the incoming message is the query.
// The score is BM25 (rare pieces count more, repeats and long texts count less) over runs of
// characters inside words, which survives misspelling, endings and Japanese, where words have
// no edges. Which method finds a planted moment how often is measured in eval/README.md,
// "Similar moments".
import { turnsOf, type Turn } from './evidence';
import type { Message } from './model';
import { cpSlice } from './py';
import { REPLY_LIMITS, type Moment } from './reply-types';
import { flagsOfText } from './safety';
import { stopsOf } from './situation';

export interface MomentOptions {
  /** The reader's name in the chat. */
  me: string;
  /** How many, at most (default and upper bound 3). */
  max?: number;
  /** Positions of messages that must not come back (the lines sent as "just before"). */
  exclude?: ReadonlySet<number>;
}

/** Folded for comparison: width, case, accents, stretched letters, and the commonest short
 *  forms of texting written out, so "u" and "you" are one word. */
const SHORT: Record<string, string> = {
  u: 'you', ur: 'your', r: 'are', wyd: 'what you doing', wya: 'where you at', hbu: 'how about you', tmrw: 'tomorrow', tmr: 'tomorrow', tn: 'tonight', bc: 'because', cuz: 'because', pls: 'please', thx: 'thanks', ty: 'thanks',
  rn: 'right now', idk: 'i dont know', omw: 'on my way', gn: 'goodnight', gm: 'good morning', q: 'que', k: 'que', xq: 'porque', pq: 'porque', tmb: 'tambien', bn: 'bien', dnd: 'donde', tqm: 'te quiero mucho', finde: 'fin de semana', porfa: 'por favor',
};
export function foldForSearch(text: string): string {
  return text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/['’]/g, '')
    .replace(/(\p{Script=Latin})\1{2,}/gu, '$1').replace(/[ーｰ〜～]{2,}/g, 'ー').replace(/[a-z]+/g, (w) => (Object.hasOwn(SHORT, w) ? (SHORT[w] as string) : w));
}

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
/** The pieces two texts are compared by: whole words and runs of four characters for scripts
 *  with spaces, runs of two and three for Japanese. */
export function piecesOf(text: string): string[] {
  const out: string[] = [];
  for (const word of foldForSearch(text).match(/[\p{L}\p{N}ー]+/gu) ?? []) {
    const chars = [...word];
    if (JAPANESE.test(word)) {
      if (chars.length === 1) out.push(word);
      for (const n of [2, 3]) for (let i = 0; i + n <= chars.length; i++) out.push(chars.slice(i, i + n).join(''));
      continue;
    }
    out.push(`${word} `);
    for (let i = 0; i + 4 <= chars.length; i++) out.push(chars.slice(i, i + 4).join(''));
  }
  return out;
}

const K1 = 1.2;
const B = 0.6;
/** Share of the best score the query could get. Under this, "similar" would be a lie. */
export const MOMENT_MIN_SCORE = 0.22;

interface Doc {
  their: Turn;
  mine: Turn;
  back: number | null;
  them: string;
}

/** BM25 of every document for a query, as a share of what the query scores against itself. */
export function rankTexts(query: string, texts: readonly string[]): number[] {
  const wanted = new Map<string, number>();
  for (const p of piecesOf(query)) if (!wanted.has(p)) wanted.set(p, wanted.size);
  if (wanted.size === 0) return texts.map(() => 0);
  const df = new Array<number>(wanted.size).fill(0);
  let total = 0;
  const hits: { counts: Map<number, number>; size: number }[] = [];
  for (const text of texts) {
    const counts = new Map<number, number>();
    const pieces = piecesOf(text);
    for (const p of pieces) {
      const at = wanted.get(p);
      if (at !== undefined) counts.set(at, (counts.get(at) ?? 0) + 1);
    }
    for (const at of counts.keys()) (df[at] as number)++;
    total += pieces.length;
    hits.push({ counts, size: pieces.length });
  }
  const n = texts.length;
  const mean = total / Math.max(1, n) || 1;
  const idf = df.map((d) => Math.log(1 + (n - d + 0.5) / (d + 0.5)));
  const best = idf.reduce((a, b) => a + b, 0) || 1;
  return hits.map(({ counts, size }) => {
    let s = 0;
    for (const [at, tf] of counts) s += (idf[at] as number) * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * size) / mean)));
    return s / (best * (K1 + 1)) * 2.2;
  });
}

const textOf = (messages: readonly Message[], t: Turn): string => {
  const sender = (messages[t.from] as Message).sender;
  const parts: string[] = [];
  for (let i = t.from; i <= t.to; i++) {
    const m = messages[i] as Message;
    if (m.sender === sender && m.kind === 'text' && m.text.trim() !== '') parts.push(m.text.trim());
  }
  return parts.join('\n');
};

/** A moment about a serious topic is never brought back, whoever wrote it. */
const serious = (text: string): boolean => flagsOfText(text).length > 0 || stopsOf(text).length > 0;

export function findSimilarMoments(messages: readonly Message[], incoming: string, opts: MomentOptions): Moment[] {
  const max = Math.max(0, Math.min(REPLY_LIMITS.moments, opts.max ?? REPLY_LIMITS.moments));
  const turns = turnsOf(messages, opts.me);
  const docs: Doc[] = [];
  for (let k = 0; k + 1 < turns.length; k++) {
    const their = turns[k] as Turn;
    const mine = turns[k + 1] as Turn;
    if (their.mine || !mine.mine || mine.startTs - their.endTs >= 24 * 3_600_000) continue;
    const next = turns[k + 2];
    const them = textOf(messages, their);
    if (them === '') continue;
    const back = next !== undefined && !next.mine && next.startTs - mine.endTs < 24 * 3_600_000 ? Math.max(0, Math.round((next.startTs - mine.endTs) / 60_000)) : null;
    docs.push({ their, mine, back, them });
  }
  if (docs.length === 0 || max === 0) return [];
  const scores = rankTexts(incoming, docs.map((d) => d.them));
  const order = scores.map((s, i) => [s, i] as const).filter(([s]) => s >= MOMENT_MIN_SCORE).sort((x, y) => y[0] - x[0] || y[1] - x[1]);

  const out: { at: number; moment: Moment }[] = [];
  const said = new Set<string>();
  for (const [, i] of order) {
    if (out.length >= max) break;
    const d = docs[i] as Doc;
    if (opts.exclude !== undefined) {
      let hidden = false;
      for (let j = d.their.from; j <= d.mine.to; j++) if (opts.exclude.has(j)) hidden = true;
      if (hidden) continue;
    }
    const you = textOf(messages, d.mine);
    if (you === '' || serious(d.them) || serious(you)) continue;
    // The same answer to the same words twice tells nothing new.
    const key = `${foldForSearch(d.them)}\n${foldForSearch(you)}`;
    if (said.has(key)) continue;
    said.add(key);
    out.push({ at: i, moment: { id: `m${d.their.from}`, iso: (messages[d.their.from] as Message).iso, them: cpSlice(d.them, REPLY_LIMITS.momentText), you: cpSlice(you, REPLY_LIMITS.momentText), backMin: d.back } });
  }
  return out.map((o) => o.moment);
}
