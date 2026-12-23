// doubtful: the question the stop coach asks when its rules are silent but the wording is not.
//
// Rules hold what somebody thought of. On sentences they have never seen they miss about half of
// the refusals, crises and ages (eval/README.md, "The stop coach"). A small classifier, learned
// from the same sentences, sees about half of what they miss, and is wrong too often to stop
// anybody. So it never stops: it asks the reader, who knows the person, to read again.
//
// Logistic regression on hashed words, word pairs and runs of characters. The weights are
// numbers in a file (doubt-weights.ts, made by `npm run studies -w eval -- doubt`), it is one
// model for the three languages, and everything happens on the device.
import { DOUBT_BIAS, DOUBT_SCALE, DOUBT_WEIGHTS } from './doubt-weights';

export const DOUBT_BITS = 14;
/** At this probability the question is asked. */
export const DOUBT_AT = 0.5;
/** Of a longer text only the last characters are read: a wall of words is no single thought. */
const MAX_CHARS = 600;

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) & ((1 << DOUBT_BITS) - 1);
};

/** What the classifier sees of a text: words, word pairs, and runs of 3 to 5 characters (1 to 3
 *  in Japanese), each as a number. */
export function doubtFeatures(text: string): number[] {
  const t = text.slice(-MAX_CHARS).normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[’']/g, '');
  const out = new Set<number>();
  const words = t.match(/[\p{L}\p{N}]+/gu) ?? [];
  words.forEach((word, i) => {
    out.add(hash(`w:${word}`));
    if (i > 0) out.add(hash(`p:${words[i - 1]} ${word}`));
  });
  const chars = [...` ${t} `];
  for (const n of /[\u3040-\u30ff\u3400-\u9fff]/.test(t) ? [1, 2, 3] : [3, 4, 5]) for (let i = 0; i + n <= chars.length; i++) out.add(hash(`c${n}:${chars.slice(i, i + n).join('')}`));
  return [...out];
}

let weights: Int8Array | undefined;
/** The weights, written as base64 of one signed byte each. */
function load(): Int8Array {
  if (weights === undefined) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const value = new Map([...A].map((c, i) => [c, i]));
    weights = new Int8Array(1 << DOUBT_BITS);
    let bits = 0;
    let held = 0;
    let at = 0;
    for (const c of DOUBT_WEIGHTS) {
      const v = value.get(c);
      if (v === undefined) continue; // the padding
      held = ((held << 6) | v) & 0xffffff;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        weights[at++] = (held >> bits) & 0xff;
      }
    }
  }
  return weights;
}

/** How likely it is, between 0 and 1, that this message is one of those the coach is for. The
 *  number is not calibrated and is never shown. */
export function doubtOf(text: string): number {
  const f = doubtFeatures(text);
  if (f.length === 0) return 0;
  const w = load();
  let sum = 0;
  for (const i of f) sum += w[i] as number;
  return 1 / (1 + Math.exp(-(DOUBT_BIAS + (sum * DOUBT_SCALE) / Math.sqrt(f.length))));
}

export const doubtful = (text: string): boolean => /\p{L}/u.test(text) && doubtOf(text) >= DOUBT_AT;
