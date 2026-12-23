import { flagsOfText, REPLY_PARTS, type ReplyPart, type ReplyRequest } from '../core';
import type { ReplyConsentRecord } from '../storage';

// Which parts of a reply request go, and whether an earlier agreement covers them. Everything
// here works on the request object itself: the preview shows it, and it is what is sent.

/** What the user left out: whole parts, and single moments by id. */
export interface Out {
  parts: readonly ReplyPart[];
  moments: readonly string[];
}
export const NOTHING_OUT: Out = { parts: [], moments: [] };

/** The parts this request carries, in the order the preview shows them. */
export function partsOf(request: ReplyRequest): ReplyPart[] {
  return REPLY_PARTS.filter((part) => request[part] !== undefined);
}

/** The request without what was left out. A list with nothing left in it goes altogether. */
export function takeOut(request: ReplyRequest, out: Out): ReplyRequest {
  const next: ReplyRequest = { ...request };
  for (const part of out.parts) delete next[part];
  if (next.moments) {
    const moments = next.moments.filter((m) => !out.moments.includes(m.id));
    if (moments.length > 0) next.moments = moments;
    else delete next.moments;
  }
  return next;
}

/** The request as the text that is shown, remembered and sent. One function, so the three can
 *  never differ by a space. */
export function replyText(request: ReplyRequest): string {
  return JSON.stringify(request);
}

/** Parts the user typed, or saw on the screen before, in the step that sends them. They need no
 *  standing agreement of their own; everything else comes out of the chat and does. */
const OWN_WORDS: readonly ReplyPart[] = ['note', 'avoid'];

/** What a standing agreement remembers when it is given for this request. */
export function agreedParts(request: ReplyRequest): ReplyPart[] {
  return partsOf(request).filter((part) => !OWN_WORDS.includes(part));
}

/** What has to be left out so that nothing goes that was not agreed to. */
export function beyond(request: ReplyRequest, agreed: ReplyConsentRecord): ReplyPart[] {
  return agreedParts(request).filter((part) => !agreed.parts.includes(part));
}

/**
 * Is there a serious topic in or near this message (`care`), or in an old message the request
 * carries? RUMU never picks such a message as a similar moment, but a standing agreement was
 * given without seeing this one, so it is not left to that alone: a request like this is
 * always shown first, whatever was agreed.
 */
export function needsAnotherLook(request: ReplyRequest): boolean {
  if (request.care && request.care.length > 0) return true;
  const old = [...(request.before ?? []).map((line) => line.text), ...(request.moments ?? []).flatMap((m) => [m.them, m.you])];
  return old.some((text) => flagsOfText(text).length > 0);
}

/** The same content asked for again: only the vibe differs, or which replies were already
 *  shown. What the user agreed to a moment ago covers it. */
export function sameContent(a: ReplyRequest, b: ReplyRequest): boolean {
  const content = ({ vibe: _vibe, avoid: _avoid, ...rest }: ReplyRequest) => JSON.stringify(rest);
  return content(a) === content(b);
}
