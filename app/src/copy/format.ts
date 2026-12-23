import { validateReplyRequest, type NarrativeRequest, type Participant, type ReplyFeedback, type ReplyRequest } from '../core';
import { KINDS, packTexts, printed, textsOf, type CompactMessages } from '../engine/compact';
import type { ChatRecord, ConsentRecord, NarrativeRecord, ReplyConsentRecord, ReplyRecord, Settings, StatsRecord } from '../storage/records';

// "Save a copy of my data": one JSON file with everything RUMU keeps on this device, written so
// that a person can read it and RUMU can take it back. The format, version 1:
//
//   {
//     "format": "rumu-copy", "version": 1, "made": "2026-12-23T01:05:00.000Z",
//     "settings": { "language": "en", ... },
//     "chats": [ {
//       "chat":     what the chats list knows: names, dates, counts, which one is you
//       "messages": [ { "at": "2025-01-10T11:11:00", "from": "Maya", "kind": "text", "text": "hi" }, ... ]
//       "raw":      the file's own text, only while its date order is still an open question
//       "numbers":  the counts behind the screens, and the safety topics found
//       "report", "agreements": the written report, and what was agreed to, when there is any
//     } ],
//     "replies":  [ what was asked, what came back, what was said about it ]
//   }
//
// Times of messages are the wall clock of the export, with no zone, as everywhere in RUMU.
// Reading trusts nothing: the file may have been edited, cut short or made by someone else.
// Numbers are counted again from the messages, and agreements are left behind on purpose:
// what was agreed on another device, or long ago, is asked again.

export const COPY_FORMAT = 'rumu-copy';
export const COPY_VERSION = 1;
/** Far above any real copy; stops a wrong file from being read into a phone's memory. */
export const COPY_MAX_BYTES = 512 * 1024 * 1024;

export interface CopyChat {
  chat: ChatRecord;
  messages: CompactMessages;
  raw?: string;
  numbers?: StatsRecord;
  report?: NarrativeRecord;
  agreements?: { report?: ConsentRecord; replies?: ReplyConsentRecord };
}

/** 'YYYY-MM-DDTHH:MM:SS', and the milliseconds only where a message has any. */
export function atFromTs(ts: number): string {
  return new Date(ts).toISOString().replace(/(?:\.000)?Z$/, '');
}

/** The first lines of the file, up to the list of chats. */
export function copyHead(made: Date, settings: Settings): string {
  const line = (key: string, value: unknown) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`;
  return `{\n${line('format', COPY_FORMAT)}${line('version', COPY_VERSION)}${line('made', made.toISOString())}${line('settings', settings)}  "chats": [`;
}

/** The end of the file: everything that belongs to no chat's own entry. */
export function copyTail(replies: readonly ReplyRecord[]): string {
  return `\n  ],\n  "replies": ${indent(JSON.stringify(replies, null, 2), 2)}\n}\n`;
}

const indent = (json: string, by: number) => json.replaceAll('\n', `\n${' '.repeat(by)}`);

/** One chat's entry, in pieces: a long chat's messages are made a few thousand at a time, one
 *  message per line. */
export function* copyChat(entry: CopyChat, first: boolean): Generator<string> {
  const { chat, messages: m, raw, numbers, report, agreements } = entry;
  yield `${first ? '' : ','}\n    {\n      "chat": ${indent(JSON.stringify(chat, null, 2), 6)},\n`;
  for (const [key, value] of Object.entries({ raw, numbers, report, agreements })) {
    if (value !== undefined) yield `      ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`;
  }
  yield '      "messages": [';
  const STEP = 5_000;
  const texts = textsOf(m);
  for (let from = 0; from < m.ts.length; from += STEP) {
    let piece = '';
    for (let i = from; i < Math.min(from + STEP, m.ts.length); i++) {
      const message = { at: atFromTs(m.ts[i]!), from: m.senders[m.sender[i]!], kind: KINDS[m.kind[i]!], text: texts[i] };
      piece += `${i === 0 ? '' : ','}\n        ${JSON.stringify(message)}`;
    }
    yield piece;
  }
  yield '\n      ]\n    }';
}

// ---------------------------------------------------------------- reading it back

export class CopyProblem extends Error {
  constructor(where: string) {
    super(`not a copy RUMU can read: ${where}`);
    this.name = 'CopyProblem';
  }
}

/** Is this text one of our copies (whole, damaged or newer)? Looks at its first characters. */
export function looksLikeCopy(text: string): boolean {
  return /^\uFEFF?\s*\{\s*"format"\s*:\s*"rumu-copy"/.test(text.slice(0, 200));
}

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const isString = (x: unknown): x is string => typeof x === 'string';
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isCount = (x: unknown): x is number => isNumber(x) && Number.isInteger(x) && x >= 0;
const isBoolean = (x: unknown): x is boolean => typeof x === 'boolean';
const orNull = <T,>(test: (x: unknown) => x is T) => (x: unknown): x is T | null => x === null || test(x);
const oneOf = <T extends string>(...all: readonly T[]) => (x: unknown): x is T => isString(x) && (all as readonly string[]).includes(x);
const listOf = <T,>(test: (x: unknown) => x is T) => (x: unknown): x is T[] => Array.isArray(x) && x.every(test);

/** Take named fields out of an object, each checked; anything else in it is left behind. */
function take<T>(value: unknown, where: string, fields: { [K in keyof T]-?: (x: unknown) => boolean }): T {
  if (!isObject(value)) throw new CopyProblem(where);
  const out: Json = {};
  for (const [key, test] of Object.entries(fields) as [string, (x: unknown) => boolean][]) {
    if (!test(value[key])) throw new CopyProblem(`${where}.${key}`);
    if (value[key] !== undefined) out[key] = value[key];
  }
  return out as T;
}
const optional = (test: (x: unknown) => boolean) => (x: unknown) => x === undefined || test(x);

const ID = /^[0-9A-Za-z-]{1,64}$/;
const isId = (x: unknown): x is string => isString(x) && ID.test(x);
const isParticipant = (x: unknown): x is Participant => isObject(x) && isString(x.name) && isCount(x.count);

function readChat(value: unknown): ChatRecord {
  return take<ChatRecord>(value, 'chat', {
    id: isId,
    fileName: isString,
    sample: isBoolean,
    source: isString,
    dateOrder: oneOf('dmy', 'mdy', 'ymd'),
    dateOrderDecided: isBoolean,
    linesRead: isCount,
    linesUnparsed: isCount,
    participants: listOf(isParticipant),
    me: orNull(isString),
    meAnswered: isBoolean,
    owner: optional(isString),
    messageCount: isCount,
    firstIso: orNull(isString),
    lastIso: orNull(isString),
    importedAt: isNumber,
  });
}

function readMessages(value: unknown): CompactMessages {
  if (!Array.isArray(value)) throw new CopyProblem('messages');
  const n = value.length;
  const texts = new Array<string>(n);
  const out = { senders: [] as string[], ts: new Float64Array(n), sender: new Uint16Array(n), kind: new Uint8Array(n) };
  const index = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const m = value[i] as Json | null;
    if (!isObject(m) || !isString(m.at) || !isString(m.from) || !isString(m.text)) throw new CopyProblem(`messages.${i}`);
    const ts = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?$/.test(m.at) ? Date.parse(`${m.at}Z`) : NaN;
    const kind = KINDS.indexOf(m.kind as never);
    if (!Number.isFinite(ts) || kind < 0) throw new CopyProblem(`messages.${i}`);
    let s = index.get(m.from);
    if (s === undefined) {
      s = out.senders.length;
      if (s > 1_000) throw new CopyProblem('messages: too many names');
      out.senders.push(m.from);
      index.set(m.from, s);
    }
    out.ts[i] = ts;
    out.sender[i] = s;
    out.kind[i] = kind;
    texts[i] = m.text;
  }
  return printed({ ...out, text: packTexts(texts) });
}

const isClaim = (x: unknown) =>
  isObject(x) &&
  ((x.kind === 'stat' && isString(x.path) && (isNumber(x.value) || isString(x.value))) ||
    (x.kind === 'quote' && isString(x.excerpt) && isString(x.text) && (x.by === 'you' || x.by === 'them')));
const isSection = (x: unknown) => isObject(x) && isString(x.id) && Array.isArray(x.paragraphs) && x.paragraphs.every((p) => isObject(p) && isString(p.text) && Array.isArray(p.claims) && p.claims.every(isClaim));
const isNarrative = (x: unknown) => isObject(x) && x.v === 1 && oneOf('en', 'es', 'ja')(x.lang) && isString(x.headline) && Array.isArray(x.sections) && x.sections.every(isSection);
const isNarrativeRequest = (x: unknown): x is NarrativeRequest =>
  isObject(x) &&
  x.v === 1 &&
  isObject(x.names) &&
  isObject(x.stats) &&
  Array.isArray(x.excerpts) &&
  x.excerpts.every((e) => isObject(e) && isString(e.id) && isString(e.iso) && (e.sender === 'you' || e.sender === 'them') && isString(e.text) && isString(e.why));

function readReport(value: unknown, chatId: string): NarrativeRecord {
  const report = take<NarrativeRecord>(value, 'report', {
    chatId: isId,
    narrative: isNarrative,
    rejected: listOf((r): r is never => isObject(r) && isString(r.section) && isNumber(r.index) && isString(r.reason)),
    headlineDropped: isBoolean,
    request: isNarrativeRequest,
    model: isString,
    createdAt: isNumber,
  });
  if (report.chatId !== chatId) throw new CopyProblem('report.chatId');
  return report;
}

const isBasis = (x: unknown) =>
  isObject(x) &&
  ((x.kind === 'style' && isString(x.fact)) || ((x.kind === 'moment' || x.kind === 'evidence') && isString(x.id)) || (x.kind === 'incoming' && isString(x.text)) || x.kind === 'note');
const isOption = (x: unknown): x is never => isObject(x) && isString(x.text) && isString(x.why) && Array.isArray(x.basis) && x.basis.every(isBasis);
const isThumb = (x: unknown): x is ReplyFeedback => isObject(x) && isString(x.text) && isString(x.vibe) && isBoolean(x.up) && isString(x.at);

export function readReply(value: unknown): ReplyRecord {
  return take<ReplyRecord>(value, 'replies', {
    id: isId,
    chatId: orNull(isId),
    me: orNull(isString),
    createdAt: isNumber,
    request: (x): x is ReplyRequest => validateReplyRequest(x).ok,
    options: listOf(isOption),
    rejected: listOf((r): r is never => isObject(r) && isNumber(r.index) && isString(r.reason)),
    model: isString,
    feedback: listOf(isThumb),
    copied: listOf(isString),
  });
}

export interface ReadCopy {
  settings: Settings;
  chats: { chat: ChatRecord; messages: CompactMessages; raw?: string; report?: NarrativeRecord }[];
  replies: ReplyRecord[];
}

/** The whole file, checked. Throws CopyProblem for anything that is not a copy this version of
 *  RUMU wrote or could have written. */
export function readCopy(text: string): ReadCopy {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new CopyProblem('not whole');
  }
  if (!isObject(file) || file.format !== COPY_FORMAT) throw new CopyProblem('format');
  if (file.version !== COPY_VERSION) throw new CopyProblem('version');
  if (!Array.isArray(file.chats) || !Array.isArray(file.replies)) throw new CopyProblem('lists');
  // An age confirmation in the file is left behind like the agreements: whoever reads a copy
  // back has just answered that question for themselves, on this device.
  const settings = take<Omit<Settings, 'ageConfirmed'>>(file.settings, 'settings', {
    language: optional(oneOf('en', 'es', 'ja')),
    lastChatId: optional(isId),
  });
  const seen = new Set<string>();
  const chats = file.chats.map((entry: unknown) => {
    if (!isObject(entry)) throw new CopyProblem('chats');
    const chat = readChat(entry.chat);
    if (seen.has(chat.id)) throw new CopyProblem('the same chat twice');
    seen.add(chat.id);
    const messages = readMessages(entry.messages);
    if (messages.ts.length !== chat.messageCount) throw new CopyProblem('messages missing');
    if (chat.me !== null && !messages.senders.includes(chat.me)) throw new CopyProblem('chat.me');
    if (entry.raw !== undefined && !isString(entry.raw)) throw new CopyProblem('raw');
    return {
      chat,
      messages,
      ...(entry.raw === undefined ? {} : { raw: entry.raw as string }),
      ...(entry.report === undefined ? {} : { report: readReport(entry.report, chat.id) }),
    };
  });
  return { settings, chats, replies: file.replies.map(readReply) };
}

