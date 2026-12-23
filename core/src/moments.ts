// findSimilarMoments: earlier times the other person wrote something like the incoming
// message, with what the reader answered. All on the device: no service, no embeddings.
//
// Each of their turns that got an answer is a document; the incoming message is the query.
// The score is BM25 (rare words count more, repeats and long texts count less) over whole
// words, and over pairs of characters in Japanese. In eval/README.md, "Similar moments", it
// finds far more than the latest exchanges or plain word overlap, and about as much as matching
// parts of words, which costs more. It knows words, not meanings: "i got promoted" does not
// find "they made me team lead".
import { turnsOf, type Turn } from './evidence';
import type { Message } from './model';
import { maskPrivate } from './mask';
import { cpSlice } from './py';
import { visibleText } from './reading';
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

/** Words that hold sentences together, folded. Two texts that share only these share nothing. */
export const GLUE_WORDS: ReadonlySet<string> = new Set(`the a an and or but to of in on at for with from is are am was were be been it its this that these those i im me my you your u ur we us our they them
he she his her so if not no do did does dont just now then too very really have has had will would can could ill id ive got get go going el la los las
un una unos unas y o pero de del en con por para es son era fue ser estar esta este esto ese eso yo tu te se mi lo le que si ya muy mas tan ha voy va
estoy hay como cuando what who when where why how much many any some all more also there here back up down out off about again still never always only
one bien mal donde quien cual porque todo nada algo mucho otra otro vez aqui ahi alli tambien eres somos fui haces hace estas thing things want like
know think make made see look say said tell`.split(/\s+/));

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
/** The pieces two texts are compared by: whole words, and for Japanese, where words have no
 *  edges, every two characters in a row (a lone character by itself). */
export function piecesOf(text: string): string[] {
  const out: string[] = [];
  for (const word of foldForSearch(text).match(/[\p{L}\p{N}ー]+/gu) ?? []) {
    if (!JAPANESE.test(word)) {
      out.push(word);
      continue;
    }
    const chars = [...word];
    if (chars.length === 1) out.push(word);
    for (let i = 0; i + 2 <= chars.length; i++) out.push(chars.slice(i, i + 2).join(''));
  }
  return out;
}

const K1 = 1.2;
const B = 0.6;
/** When a moment is alike enough to be called similar: it shares a word that is rare in this
 *  chat (its weight at least this share of the weight of a word said once) and a tenth of the
 *  message's weight; or two telling words and a third of the weight ("free later"); or it is
 *  most of the message. Under that, "similar" would be a lie. */
const RARE = 0.6;
const SOME = 0.1;
const THIRD = 1 / 3;
const MOST = 0.6;

interface Doc {
  their: Turn;
  mine: Turn;
  back: number | null;
  them: string;
}

/** A piece that can make two texts alike by itself: no grammar, and in Japanese something with
 *  a kanji or katakana in it (pairs of hiragana are mostly endings). */
const telling = (piece: string): boolean => (JAPANESE.test(piece) ? /[\u30a1-\u30ff\u3400-\u9fff]/.test(piece) : piece.length > 1 && !GLUE_WORDS.has(piece));

/** BM25 of every text for a query; 0 for a text that is not alike enough. */
export function rankTexts(query: string, texts: readonly string[]): number[] {
  const wanted = new Map<string, number>();
  for (const p of piecesOf(query)) if (!wanted.has(p)) wanted.set(p, wanted.size);
  if (wanted.size === 0 || texts.length === 0) return texts.map(() => 0);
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
  const mean = total / n || 1;
  const weight = df.map((d) => Math.log(1 + (n - d + 0.5) / (d + 0.5)));
  const whole = weight.reduce((a, b) => a + b, 0);
  const once = Math.log(1 + (n - 0.5) / 1.5);
  const tells = [...wanted.keys()].map(telling);
  return hits.map(({ counts, size }) => {
    let score = 0;
    let matched = 0;
    let rarest = 0;
    let told = 0;
    for (const [at, tf] of counts) {
      const v = weight[at] as number;
      matched += v;
      if (tells[at]) {
        rarest = Math.max(rarest, v);
        told++;
      }
      score += v * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * size) / mean)));
    }
    const alike = (rarest >= RARE * once && matched >= SOME * whole) || (told >= 2 && matched >= THIRD * whole) || matched >= MOST * whole;
    return alike && matched > 0 ? score : 0;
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

/** Masked first and cut afterwards: a number across the cut would lose the end by which it is
 *  recognised, and its beginning would stay. */
const excerpt = (text: string): string => cpSlice(maskPrivate(visibleText(text)), REPLY_LIMITS.momentText).trim();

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
  const order = scores.map((s, i) => [s, i] as const).filter(([s]) => s > 0).sort((x, y) => y[0] - x[0] || y[1] - x[1]);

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
    out.push({ at: i, moment: { id: `m${d.their.from}`, iso: (messages[d.their.from] as Message).iso, them: excerpt(d.them), you: excerpt(you), backMin: d.back } });
  }
  return out.map((o) => o.moment);
}
