import { foldQuote, MASK_PATTERN } from '../core';

export interface TextPart {
  text: string;
  /** True for a mask: shown visibly as something that was replaced, not as the user's words. */
  mask: boolean;
}

/** An excerpt's text cut into plain runs and the core's masks, in order. Joining the parts
 *  gives the text back. */
export function splitMasks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const found of text.matchAll(MASK_PATTERN)) {
    if (found.index > from) parts.push({ text: text.slice(from, found.index), mask: false });
    parts.push({ text: found[0], mask: true });
    from = found.index + found[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), mask: false });
  return parts;
}

/**
 * Where the quoted words sit in an excerpt, compared with the checker's own folding (case,
 * width, quotation style, whitespace): [start, end) in the original text, or null when they
 * are not there (then the excerpt is simply shown unmarked).
 */
export function findQuote(text: string, quote: string): [number, number] | null {
  const wanted = foldQuote(quote);
  if (wanted === '') return null;
  // Fold the text one character at a time, remembering which original index each folded
  // character came from.
  let folded = '';
  const origin: number[] = [];
  let space = true; // leading whitespace is dropped, as trim() does
  for (let i = 0; i < text.length; i++) {
    const piece = foldQuote(text.charAt(i));
    if (piece === '') {
      if (!space) {
        folded += ' ';
        origin.push(i);
        space = true;
      }
      continue;
    }
    folded += piece;
    for (let k = 0; k < piece.length; k++) origin.push(i);
    space = false;
  }
  const at = folded.indexOf(wanted);
  const start = origin[at];
  const last = origin[at + wanted.length - 1];
  if (at < 0 || start === undefined || last === undefined) return null;
  return [start, last + 1];
}
