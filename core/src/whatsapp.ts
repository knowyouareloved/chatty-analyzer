// WhatsApp chat exports, iOS and Android, exactly as the Python reference reads them
// (reference/chatty_analyzer/parse.py). The two regular expressions below are the Python ones
// written for JavaScript: `\d` there means any Unicode decimal digit and `\s` any Unicode
// space, so both are spelled out here.
//
//   iOS:     [09/11/2024, 20:52:13] Name: text
//   Android: 09/11/2024, 20:52 - Name: text      (also 9/11/24, 8:52 PM - Name: text)

import type { Kind, Message } from './model';
import { pyInt, pyStrip } from './py';
import { wallTime, type WallTime } from './time';

/** Python's `\s` for text: str.isspace(). (JavaScript's `\s` differs on U+001C..1F, U+0085, U+FEFF.) */
export const PY_SPACE = '\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';

const stamp = (d: string): string =>
  `(${d}{1,2})/(${d}{1,2})/(${d}{2,4}),? (${d}{1,2}):(${d}{2})(?::(${d}{2}))?[${PY_SPACE}]?([AaPp][Mm])?`;
const tail = '([^:]+): (.*)$';

const IOS = new RegExp(`^\\u200e?\\[${stamp('[0-9]')}\\] ${tail}`, 's');
const ANDROID = new RegExp(`^\\u200e?${stamp('[0-9]')} - ${tail}`, 's');
// The same two patterns with Python's `\d` (any Unicode decimal digit). Only tried when the
// start of the line has a digit outside ASCII, so ordinary exports never pay for them.
const IOS_ANY_DIGIT = new RegExp(`^\\u200e?\\[${stamp('\\p{Nd}')}\\] ${tail}`, 'su');
const ANDROID_ANY_DIGIT = new RegExp(`^\\u200e?${stamp('\\p{Nd}')} - ${tail}`, 'su');
const OTHER_DIGIT = /[^\x00-\x7f]/;
const HEADER_MAX = 48; // longest possible timestamp part, in UTF-16 units

/** The raw pieces of a line that starts a message, before any date arithmetic. */
export interface Header {
  source: 'whatsapp-ios' | 'whatsapp-android';
  /** First and second number of the date: day and month in an order not yet known. */
  a: string;
  b: string;
  year: string;
  hour: string;
  minute: string;
  second: string | undefined;
  ampm: string | undefined;
  sender: string;
  text: string;
}

function header(source: Header['source'], m: RegExpExecArray): Header {
  return {
    source,
    a: m[1] as string,
    b: m[2] as string,
    year: m[3] as string,
    hour: m[4] as string,
    minute: m[5] as string,
    second: m[6],
    ampm: m[7],
    sender: m[8] as string,
    text: m[9] as string,
  };
}

/** Match one line against the message-start patterns; null for a continuation line. */
export function matchHeader(line: string): Header | null {
  const ios = IOS.exec(line);
  if (ios) return header('whatsapp-ios', ios);
  const android = ANDROID.exec(line);
  if (android) return header('whatsapp-android', android);
  if (OTHER_DIGIT.test(line.slice(0, HEADER_MAX))) {
    const ios2 = IOS_ANY_DIGIT.exec(line);
    if (ios2) return header('whatsapp-ios', ios2);
    const android2 = ANDROID_ANY_DIGIT.exec(line);
    if (android2) return header('whatsapp-android', android2);
  }
  return null;
}


/** The kind of a message, from its full text (Python `_classify`). The checks are substring
 *  checks on the lowercased text with left-to-right marks removed, in this order. */
export function classify(text: string): Kind {
  const t = text.toLowerCase().replaceAll('\u200e', '');
  if (t.includes('omitted') || t.includes('<attached:')) return 'media';
  if (t.includes('voice call') || t.includes('video call') || t.includes('group call')) return 'call';
  if (t.includes('this message was deleted') || t.includes('you deleted this message')) return 'deleted';
  if (t.includes('end-to-end encrypted')) return 'system';
  return 'text';
}

/** The time a header line states, reading its date day-first or month-first. Null when the
 *  date or time does not exist (Python raises ValueError there and the line is skipped). */
export function headerTime(h: Header, dayFirst: boolean): WallTime | null {
  const a = pyInt(h.a);
  const b = pyInt(h.b);
  const day = dayFirst ? a : b;
  const month = dayFirst ? b : a;
  // A two-digit year is 20xx. Three and four digits are taken as written, as in Python.
  const year = pyInt(h.year) + ([...h.year].length === 2 ? 2000 : 0);
  let hour = pyInt(h.hour);
  if (h.ampm !== undefined) hour = (hour % 12) + (h.ampm.toLowerCase() === 'pm' ? 12 : 0);
  return wallTime(year, month, day, hour, pyInt(h.minute), h.second === undefined ? 0 : pyInt(h.second));
}

export interface WhatsAppParse {
  /** Every kind except 'system', in file order. */
  messages: Message[];
  source: 'whatsapp-ios' | 'whatsapp-android';
  /** Lines that ended up in no message: text before the first message and impossible dates. */
  linesUnparsed: number;
}

/** Python `parse()`: a line that starts a message opens one, any other line continues the
 *  message before it, a line with an impossible date is dropped, system messages are removed. */
export function parseWhatsAppLines(lines: readonly string[], dayFirst: boolean, headers?: readonly (Header | null)[]): WhatsAppParse {
  const times: WallTime[] = [];
  const senders: string[] = [];
  const texts: string[][] = [];
  let unparsed = 0;
  let ios = 0;
  let android = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const h = headers ? (headers[i] as Header | null) : matchHeader(line);
    if (h === null) {
      const open = texts[texts.length - 1];
      if (open) open.push(line);
      else unparsed++;
      continue;
    }
    const t = headerTime(h, dayFirst);
    if (t === null) {
      unparsed++;
      continue;
    }
    if (h.source === 'whatsapp-ios') ios++;
    else android++;
    times.push(t);
    senders.push(pyStrip(h.sender));
    texts.push([h.text]);
  }
  const messages: Message[] = [];
  for (let i = 0; i < times.length; i++) {
    const parts = texts[i] as string[];
    const text = parts.length === 1 ? (parts[0] as string) : parts.join('\n');
    const kind = classify(text);
    if (kind === 'system') continue;
    const t = times[i] as WallTime;
    messages.push({ ts: t.ts, iso: t.iso, sender: senders[i] as string, text, kind });
  }
  return { messages, source: android > ios ? 'whatsapp-android' : 'whatsapp-ios', linesUnparsed: unparsed };
}
