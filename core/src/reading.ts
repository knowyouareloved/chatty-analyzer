// checkReading: what came back for a screenshot, made safe to show for correction. It takes
// whatever the network delivered and never throws. There is nothing on the device to compare
// the words with (the reader does that, with the picture in front of them), so this checks
// shape and size, and takes out what could make the text on the screen differ from the text
// that is used: control, invisible and text-direction characters.
import { cpSlice } from './py';
import type { ScreenshotReading } from './reply-types';

export const READING_LIMITS = { messages: 40, text: 2000 } as const;

// C0 and C1 controls except the line break, soft hyphen, zero-width space, direction marks,
// overrides and isolates, the invisible operators, fillers without a shape, the byte-order mark;
// and unpaired surrogates.
const INVISIBLE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff0-\ufffb]/g;
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
// The tag characters are a second alphabet that no screen draws: whole sentences can be written in
// it. Only the flags of England, Scotland and Wales are made of them.
const TAGS = /(\u{1f3f4}\u{e0067}\u{e0062}(?:\u{e0065}\u{e006e}\u{e0067}|\u{e0073}\u{e0063}\u{e0074}|\u{e0077}\u{e006c}\u{e0073})\u{e007f})|[\u{e0000}-\u{e007f}]/gu;
// Joiners and variation selectors shape the character before them: emoji, Persian and some kanji
// need one. A second one in a row shapes nothing, and neither does a joiner between two letters
// that never join, or a kanji's selector after anything else.
const IDLE = /(?<=[\u200c\u200d])[\u200c\u200d]+|(?<=[\ufe00-\ufe0f\u{e0100}-\u{e01ef}])[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]+|(?<!\p{Script=Han})[\u{e0100}-\u{e01ef}]|(?<=[\p{Script=Latin}\p{Nd}@._+-])[\u200c\u200d]+(?=[\p{Script=Latin}\p{Nd}@._+-])/gu;

/** A text without the characters that take no room on the screen. Every line break becomes the
 *  plain one and a tab a space; nothing else changes. */
export function withoutHidden(text: string): string {
  // Taking one out can bring two others together, so until nothing is left to take.
  let out = text.replace(/\r\n?|\u2028|\u2029/g, '\n').replaceAll('\t', ' ');
  for (let before = ''; before !== out; ) {
    before = out;
    out = out.replace(INVISIBLE, '').replace(TAGS, '$1').replace(IDLE, '');
  }
  return out;
}

/** A pasted or read text without characters that take no room on the screen. */
export function visibleText(text: string): string {
  return withoutHidden(text).replace(LONE, '\ufffd').trim();
}

/** The first `max` characters of a visible text. A cut can fall inside a flag, which is made of
 *  characters that are nothing by themselves; the rest of it goes too. */
export function cutVisible(text: string, max: number): string {
  return withoutHidden(cpSlice(text, max)).trim();
}

/** Does a text hold only what a reader can see? */
export function visible(text: string): boolean {
  return withoutHidden(text) === text && text.search(LONE) < 0;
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
      const text = cutVisible(visibleText(m.text.slice(0, READING_LIMITS.text * 4)), READING_LIMITS.text);
      if (text === '') continue;
      reading.messages.push({ sender: SENDERS.includes(m.sender) ? (m.sender as 'you' | 'them' | 'unknown') : 'unknown', text });
    }
    return { ok: true, reading };
  } catch {
    return { ok: false, reading: { v: 1, messages: [] } };
  }
}
