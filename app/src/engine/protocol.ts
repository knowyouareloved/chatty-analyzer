import type {
  ChatEntry,
  ChatSource,
  DateOrder,
  NarrativeLang,
  NarrativeRequest,
  Participant,
  PreparedReply,
  ReplyCheckResult,
  ReplyFeedback,
  ReplyInput,
  ReplyRequest,
  SafetyFlag,
  Stats,
} from '../core';
import type { CopyChat, ReadCopy } from '../copy/format';
import type { CompactMessages } from './compact';

// The typed message protocol between the page and the engine worker. The same request and
// event objects are used when the engine runs in-process (the fallback), so there is one
// code path to test.

/** What the user gave us: a file, or text they pasted. A file is best given as the Blob it is:
 *  handing that to the worker copies nothing, and it is read there, so that a large export is
 *  never in the page's memory. */
export type ImportInput =
  | { kind: 'blob'; name: string; blob: Blob }
  | { kind: 'file'; name: string; bytes: Uint8Array }
  | { kind: 'text'; name: string; text: string };

export interface ImportRequest {
  type: 'import';
  id: number;
  input: ImportInput;
  /** Only set when the user corrects an ambiguous day/month order. */
  dateOrder?: 'dmy' | 'mdy';
  /** The chat the user picked, when the file holds several (ChatEntry.id). */
  pick?: string;
}

/**
 * The messages of a stored chat. The worker keeps the last chat it worked on, already unpacked;
 * `key` is that chat's fingerprint, and when it is the one asked for, the messages stay out of
 * the request. When the worker does not have it, it answers 'need' and is sent the whole.
 */
export interface ChatColumns {
  messages?: CompactMessages;
  key?: string;
}

export interface AnalyzeRequest extends ChatColumns {
  type: 'analyze';
  id: number;
  /** The participant the user said is them, or null if they skipped the question. */
  me: string | null;
}

/** Work out exactly what would be sent to the narrator for a chat. Nothing is sent here: the
 *  engine has no network. The result is what the consent screen shows. */
export interface PrepareRequest extends ChatColumns {
  type: 'prepare';
  id: number;
  stats: Stats;
  /** The participant the user said is them. */
  me: string;
  lang: NarrativeLang;
  /** False (the default in the interface): the names are sent as "You" and "Them". */
  sendNames: boolean;
}

/** Work out what a message calls for: whether to stop, and if not, exactly what would be sent
 *  to ask for replies. `chat` is null for a message that belongs to no stored chat. */
export interface ReplyJobRequest extends ChatColumns {
  type: 'reply';
  id: number;
  /** Who "you" are in the chat; null when the message belongs to no stored chat. */
  me: string | null;
  input: ReplyInput;
}

/** Check what came back for a reply request, and put what passed in order. */
export interface CheckRequest {
  type: 'check';
  id: number;
  /** The model's answer as it arrived. Nothing of it has been looked at. */
  raw: unknown;
  /** The request it answers. */
  request: ReplyRequest;
  /** Every thumb given in this chat. */
  thumbs: readonly ReplyFeedback[];
}

/** A newer export of a stored chat, put together with it. The columns are the stored chat's. */
export interface MergeRequest extends ChatColumns {
  type: 'merge';
  id: number;
  newer: CompactMessages;
  /** Who "you" are in the stored chat, or null when that is not answered. */
  me: string | null;
}

/** Drop the chat that is kept. It has no answer. */
export interface ForgetRequest {
  type: 'forget';
  id: number;
}

/** Write one chat's part of "a copy of my data" (see src/copy/format.ts). */
export interface WriteCopyRequest {
  type: 'write-copy';
  id: number;
  entry: CopyChat;
  first: boolean;
}

/** Read a copy back: every part checked, every number counted again. */
export interface ReadCopyRequest {
  type: 'read-copy';
  id: number;
  bytes: Uint8Array;
}

export type EngineRequest =
  | ImportRequest
  | AnalyzeRequest
  | PrepareRequest
  | ReplyJobRequest
  | CheckRequest
  | MergeRequest
  | ForgetRequest
  | WriteCopyRequest
  | ReadCopyRequest;

/** The stages a job goes through, in order. Progress is reported per stage because the core's
 *  functions are single synchronous calls: the bar is honest about steps, not fake percent. */
export type Stage = 'reading' | 'parsing' | 'counting';

/** PRODUCT.md 6.3: opening the file, reading the messages, counting. */
export const IMPORT_STAGES: readonly Stage[] = ['reading', 'parsing', 'counting'];
/** Counting again once the user has said which one they are. */
export const ANALYZE_STAGES: readonly Stage[] = ['counting'];

export interface ImportResult {
  /** The file inside a .zip that held the chat, or the file name itself. */
  entryName: string;
  source: ChatSource;
  dateOrder: DateOrder;
  dateOrderDecided: boolean;
  linesRead: number;
  linesUnparsed: number;
  participants: Participant[];
  messages: CompactMessages;
  /** Stats and flags counted before we know who "me" is (the core picks the order). */
  stats: Stats;
  flags: SafetyFlag[];
  /** The chat text itself, kept ONLY when the day/month order could not be decided, so the
   *  chat can be read again once the user says which it is. */
  text?: string;
  /** Whose export it is, when the file says so (the one name in all of its chats). */
  owner?: string;
}

/** Several chats in one file (Instagram, Telegram): the user has to say which. */
export interface ChatChoice {
  entryName: string;
  /** Latest first. */
  chats: ChatEntry[];
  owner?: string;
}

/** What opening a file came to: a chat, or a question. */
export type Opened = { chat: ImportResult } | { choose: ChatChoice };

export interface AnalyzeResult {
  stats: Stats;
  flags: SafetyFlag[];
}

export interface PrepareResult {
  request: NarrativeRequest;
}

export interface MergeResult extends AnalyzeResult {
  messages: CompactMessages;
  participants: Participant[];
  /** Messages the stored chat did not have. */
  added: number;
  /** Messages of the newer export that were there already, and how many of those were edited or
   *  deleted since. */
  already: number;
  changed: number;
  /** Minutes the newer export's clock was ahead (after a move to another time zone). */
  clockShift: number;
  /** Day and month of the stored chat had been mixed up, and are right now. */
  datesTurned?: true;
}

export interface WriteCopyResult {
  /** UTF-8, in order. */
  pieces: Uint8Array<ArrayBuffer>[];
}

export interface ReadCopyResult extends Omit<ReadCopy, 'chats'> {
  chats: (ReadCopy['chats'][number] & AnalyzeResult)[];
}

/** Why a job failed, as something the UI can explain in the user's language. */
export type EngineErrorCode =
  | 'unreadable-file' // not a .zip or .txt we can open
  | 'zip-without-chat' // a .zip that opened but holds no chat text
  | 'empty' // nothing in the file at all
  | 'no-messages' // opened fine, but nothing in it looks like a chat export
  | 'no-chats' // an Instagram or Telegram file, or other data, with no chat in it
  | 'needs-json' // an Instagram or Telegram export made as web pages
  | 'one-person' // a chat needs two people
  | 'group' // more than two people: RUMU reads chats between two
  | 'too-large' // more than the app accepts in one go
  | 'bad-copy' // meant to be a copy of RUMU's data, but damaged or from a newer version
  | 'unknown';

export interface EngineError {
  code: EngineErrorCode;
  /** For 'group': how many people wrote in the chat. */
  people?: number;
  /** Developer-facing detail; never shown as the main message. */
  detail: string;
}

/** The last event of a job says which chat the worker keeps now, if any. */
interface Kept {
  kept?: string;
}

export type EngineEvent =
  | { type: 'ready' }
  | { type: 'progress'; id: number; stage: Stage; step: number; steps: number; messages?: number }
  /** The chat this job is about is not kept here: send it along. */
  | { type: 'need'; id: number }
  | ({ type: 'imported'; id: number; result: Opened } & Kept)
  | ({ type: 'analyzed'; id: number; result: AnalyzeResult } & Kept)
  | ({ type: 'prepared'; id: number; result: PrepareResult } & Kept)
  | ({ type: 'replied'; id: number; result: PreparedReply } & Kept)
  | ({ type: 'merged'; id: number; result: MergeResult } & Kept)
  | { type: 'checked'; id: number; result: ReplyCheckResult }
  | { type: 'copy-written'; id: number; result: WriteCopyResult }
  | { type: 'copy-read'; id: number; result: ReadCopyResult }
  | { type: 'failed'; id: number; error: EngineError };

export class EngineFailure extends Error {
  readonly code: EngineErrorCode;
  readonly people: number | undefined;
  constructor(error: EngineError) {
    super(error.detail);
    this.name = 'EngineFailure';
    this.code = error.code;
    this.people = error.people;
  }
}

/** Largest input accepted, in bytes. WhatsApp exports without media are a few MB even for
 *  years of chat; this bound only stops a wrong file (a video, a backup) from freezing a phone. */
export const MAX_INPUT_BYTES = 64 * 1024 * 1024;
/** The same for a .zip, which may carry photos along. Only the chats in it are unpacked, and
 *  those have to stay under MAX_INPUT_BYTES. The whole file is in memory while it is opened, in
 *  the worker; where a phone ends such a page has not been measured. */
export const MAX_ZIP_BYTES = 256 * 1024 * 1024;

/** The most bytes a file may have, by its name. */
export const maxBytes = (name: string): number => (/\.zip$/i.test(name) ? MAX_ZIP_BYTES : MAX_INPUT_BYTES);

const EVENTS: readonly EngineEvent['type'][] = ['ready', 'progress', 'need', 'imported', 'analyzed', 'prepared', 'replied', 'merged', 'checked', 'copy-written', 'copy-read', 'failed'];
const REQUESTS: readonly EngineRequest['type'][] = ['import', 'analyze', 'prepare', 'reply', 'check', 'merge', 'forget', 'write-copy', 'read-copy'];

export function isEngineEvent(value: unknown): value is EngineEvent {
  if (typeof value !== 'object' || value === null) return false;
  return (EVENTS as readonly unknown[]).includes((value as { type?: unknown }).type);
}

export function isEngineRequest(value: unknown): value is EngineRequest {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { type?: unknown; id?: unknown };
  return (REQUESTS as readonly unknown[]).includes(v.type) && typeof v.id === 'number';
}
