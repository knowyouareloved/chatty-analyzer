import { MASK_EMAIL, MASK_LINK, MASK_PHONE } from '../core';

/** The marks the core puts where a phone number, an e-mail address or a link was. */
export const MASKS: readonly string[] = [MASK_PHONE, MASK_EMAIL, MASK_LINK];

export interface TextPart {
  text: string;
  /** True for a mask: shown visibly as something that was replaced, not as the user's words. */
  mask: boolean;
}

/** An excerpt's text cut into plain runs and masks, in order. Joining the parts gives the text back. */
export function splitMasks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let rest = text;
  while (rest.length > 0) {
    let at = -1;
    let found = '';
    for (const mask of MASKS) {
      const i = rest.indexOf(mask);
      if (i >= 0 && (at < 0 || i < at)) {
        at = i;
        found = mask;
      }
    }
    if (at < 0) {
      parts.push({ text: rest, mask: false });
      break;
    }
    if (at > 0) parts.push({ text: rest.slice(0, at), mask: false });
    parts.push({ text: found, mask: true });
    rest = rest.slice(at + found.length);
  }
  return parts;
}

/**
 * Where the quoted words sit in an excerpt, compared the way the checker compares them
 * (whitespace and case folded): [start, end) in the original text, or null when they are
 * not there (then the excerpt is simply shown unmarked).
 */
export function findQuote(text: string, quote: string): [number, number] | null {
  const fold = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const wanted = fold(quote);
  if (wanted === '') return null;
  // Fold the text while remembering which original index each folded character came from.
  let folded = '';
  const origin: number[] = [];
  let space = true; // leading whitespace is dropped, as trim() does
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (/\s/.test(ch)) {
      if (!space) {
        folded += ' ';
        origin.push(i);
        space = true;
      }
      continue;
    }
    const lower = ch.toLowerCase();
    // A character whose lower case is longer (rare) would shift the map: keep it as it is.
    folded += lower.length === 1 ? lower : ch;
    origin.push(i);
    space = false;
  }
  const at = folded.indexOf(wanted);
  if (at < 0) return null;
  const start = origin[at]!;
  const end = origin[at + wanted.length - 1]! + 1;
  return [start, end];
}
