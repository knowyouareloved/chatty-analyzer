import type { ChatSource, DateOrder, Participant, SafetyFlag, Stats } from '../core';
import type { CompactMessages } from './compact';

// The typed message protocol between the page and the engine worker. The same request and
// event objects are used when the engine runs in-process (the fallback), so there is one
// code path to test.

/** What the user gave us: a file's bytes, or text they pasted. */
export type ImportInput =
  | { kind: 'file'; name: string; bytes: Uint8Array }
  | { kind: 'text'; name: string; text: string };

export interface ImportRequest {
  type: 'import';
  id: number;
  input: ImportInput;
  /** Only set when the user corrects an ambiguous day/month order. */
  dateOrder?: 'dmy' | 'mdy';
}

export interface AnalyzeRequest {
  type: 'analyze';
  id: number;
  messages: CompactMessages;
  /** The participant the user said is them, or null if they skipped the question. */
  me: string | null;
}

export type EngineRequest = ImportRequest | AnalyzeRequest;

/** The stages a job goes through, in order. Progress is reported per stage because the core's
 *  functions are single synchronous calls: the bar is honest about steps, not fake percent. */
export type Stage = 'reading' | 'parsing' | 'people' | 'counting' | 'flags';

export const IMPORT_STAGES: readonly Stage[] = ['reading', 'parsing', 'people'];
export const ANALYZE_STAGES: readonly Stage[] = ['counting', 'flags'];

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
}

export interface AnalyzeResult {
  stats: Stats;
  flags: SafetyFlag[];
}

/** Why a job failed, as something the UI can explain in the user's language. */
export type EngineErrorCode =
  | 'unreadable-file' // not a .zip or .txt we can open
  | 'no-messages' // opened fine, but nothing in it looks like a chat export
  | 'one-person' // a chat needs two people
  | 'too-large' // more than the app accepts in one go
  | 'unknown';

export interface EngineError {
  code: EngineErrorCode;
  /** Developer-facing detail; never shown as the main message. */
  detail: string;
}

export type EngineEvent =
  | { type: 'ready' }
  | { type: 'progress'; id: number; stage: Stage; step: number; steps: number }
  | { type: 'imported'; id: number; result: ImportResult }
  | { type: 'analyzed'; id: number; result: AnalyzeResult }
  | { type: 'failed'; id: number; error: EngineError };

export class EngineFailure extends Error {
  readonly code: EngineErrorCode;
  constructor(error: EngineError) {
    super(error.detail);
    this.name = 'EngineFailure';
    this.code = error.code;
  }
}

/** Largest input accepted, in bytes. WhatsApp exports without media are a few MB even for
 *  years of chat; this bound only stops a wrong file (a video, a backup) from freezing a phone. */
export const MAX_INPUT_BYTES = 64 * 1024 * 1024;

export function isEngineEvent(value: unknown): value is EngineEvent {
  if (typeof value !== 'object' || value === null) return false;
  const t = (value as { type?: unknown }).type;
  return t === 'ready' || t === 'progress' || t === 'imported' || t === 'analyzed' || t === 'failed';
}

export function isEngineRequest(value: unknown): value is EngineRequest {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { type?: unknown; id?: unknown };
  return (v.type === 'import' || v.type === 'analyze') && typeof v.id === 'number';
}
