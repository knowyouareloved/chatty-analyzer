// checkReading: what came back for a screenshot, made safe to show for correction. It takes
// whatever the network delivered and never throws. There is nothing on the device to compare
// the words with (the reader does that, with the picture in front of them), so this checks
// shape and size, and takes out what could make the text on the screen differ from the text
// that is used: control, invisible and text-direction characters.
import { cpSlice } from './py';
import type { ScreenshotReading } from './reply-types';

export const READING_LIMITS = { messages: 40, text: 2000 } as const;

// C0 and C1 controls except the line break, soft hyphen, zero-width space, direction marks,
// overrides and isolates, the invisible operators, the byte-order mark; and unpaired
// surrogates. Joiners stay: emoji and several scripts need them.
const INVISIBLE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]/g;
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/** A pasted or read text without characters that take no room on the screen. */
export function visibleText(text: string): string {
  return text.replace(/\r\n?|\u2028|\u2029/g, '\n').replaceAll('\t', ' ').replace(INVISIBLE, '').replace(LONE, '\ufffd').trim();
}

/** Does a text hold only what a reader can see? */
export function visible(text: string): boolean {
  return text.search(INVISIBLE) < 0 && text.search(LONE) < 0;
}

const SENDERS: readonly unknown[] = ['you', 'them', 'unknown'];

export function checkReading(value: unknown): { ok: boolean; reading: ScreenshotReading } {
  const reading: ScreenshotReading = { v: 1, messages: [] };
  try {
    const o = value as { v?: unknown; messages?: unknown } | null;
    if (typeof o !== 'object' || o === null || o.v !== 1 || !Array.isArray(o.messages)) return { ok: false, reading };
    // The message to answer is the last one, so of a very long picture the end is kept.
    for (let i = Math.max(0, o.messages.length - READING_LIMITS.messages); i < o.messages.length; i++) {
      const m = o.messages[i] as { sender?: unknown; text?: unknown } | null;
      if (typeof m !== 'object' || m === null || typeof m.text !== 'string') return { ok: false, reading: { v: 1, messages: [] } };
      const text = cpSlice(visibleText(m.text.slice(0, READING_LIMITS.text * 4)), READING_LIMITS.text);
      if (text === '') continue;
      reading.messages.push({ sender: SENDERS.includes(m.sender) ? (m.sender as 'you' | 'them' | 'unknown') : 'unknown', text });
    }
    return { ok: true, reading };
  } catch {
    return { ok: false, reading: { v: 1, messages: [] } };
  }
}
