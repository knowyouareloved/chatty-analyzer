import type { CoreApi, PreparedReply } from '../core';
import { COPY_MAX_BYTES, copyChat, readCopy } from '../copy/format';
import { pack, unpack } from './compact';
import {
  ANALYZE_STAGES,
  IMPORT_STAGES,
  MAX_INPUT_BYTES,
  type AnalyzeRequest,
  type AnalyzeResult,
  type EngineError,
  type EngineErrorCode,
  type EngineEvent,
  type EngineRequest,
  type ImportRequest,
  type ImportResult,
  type PrepareRequest,
  type PrepareResult,
  type ReadCopyRequest,
  type ReadCopyResult,
  type ReplyJobRequest,
  type Stage,
  type WriteCopyRequest,
  type WriteCopyResult,
} from './protocol';

// The engine's work, independent of where it runs. The worker calls `handleRequest` from its
// message handler; the in-process fallback calls the very same function on the page.

export type Emit = (event: EngineEvent) => void;

/** Gives the host a chance to breathe between stages (the in-process fallback yields to the
 *  event loop here so the progress bar can paint; the worker does not need to). */
export type Pause = () => Promise<void>;

const noPause: Pause = () => Promise.resolve();

class Failure extends Error {
  constructor(
    readonly code: EngineErrorCode,
    detail: string,
    readonly people?: number,
  ) {
    super(detail);
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function toEngineError(error: unknown): EngineError {
  if (error instanceof Failure) {
    return error.people === undefined
      ? { code: error.code, detail: error.message }
      : { code: error.code, detail: error.message, people: error.people };
  }
  return { code: 'unknown', detail: describe(error) };
}

function stageReporter(id: number, stages: readonly Stage[], emit: Emit, pause: Pause) {
  return async (stage: Stage, messages?: number): Promise<void> => {
    const step = stages.indexOf(stage) + 1;
    emit({ type: 'progress', id, stage, step, steps: stages.length, ...(messages === undefined ? {} : { messages }) });
    await pause();
  };
}

export async function runImport(
  core: CoreApi,
  request: ImportRequest,
  emit: Emit,
  pause: Pause = noPause,
): Promise<ImportResult> {
  const at = stageReporter(request.id, IMPORT_STAGES, emit, pause);
  const { input } = request;

  await at('reading');
  let text: string;
  let entryName: string;
  if (input.kind === 'file') {
    if (input.bytes.byteLength > MAX_INPUT_BYTES) {
      throw new Failure('too-large', `${input.bytes.byteLength} bytes is over the ${MAX_INPUT_BYTES} limit`);
    }
    if (input.bytes.byteLength === 0) throw new Failure('empty', '0 bytes');
    try {
      // The limit also covers what a zip unpacks to, which can be far more than the file weighs.
      ({ text, entryName } = core.readExport(input.bytes, input.name, { maxTextBytes: MAX_INPUT_BYTES }));
    } catch (error) {
      throw new Failure(classifyReadError(error), describe(error));
    }
  } else {
    if (input.text.length > MAX_INPUT_BYTES) {
      throw new Failure('too-large', `${input.text.length} characters is over the ${MAX_INPUT_BYTES} limit`);
    }
    text = input.text;
    entryName = input.name;
  }
  if (text.trim() === '') throw new Failure('empty', 'no text');

  await at('parsing');
  let parsed;
  try {
    parsed = core.parseChat(text, request.dateOrder ? { dateOrder: request.dateOrder } : undefined);
  } catch (error) {
    throw new Failure('no-messages', describe(error));
  }
  if (parsed.messages.length === 0) {
    throw new Failure('no-messages', `0 messages in ${parsed.linesRead} lines`);
  }

  await at('counting', parsed.messages.length);
  const participants = core.participants(parsed.messages);
  if (participants.length < 2) {
    throw new Failure('one-person', `${participants.length} participant(s)`);
  }
  if (participants.length > 2) {
    throw new Failure('group', `${participants.length} participants`, participants.length);
  }
  const stats = core.computeStats(parsed.messages);
  const flags = core.findSafetyFlags(parsed.messages);

  return {
    entryName,
    source: parsed.source,
    dateOrder: parsed.dateOrder,
    dateOrderDecided: parsed.dateOrderDecided,
    linesRead: parsed.linesRead,
    linesUnparsed: parsed.linesUnparsed,
    participants,
    messages: pack(parsed.messages),
    stats,
    flags,
    ...(parsed.dateOrderDecided ? {} : { text }),
  };
}

/** The core's ExportError carries a stable `code`; anything else is simply unreadable. */
function classifyReadError(error: unknown): EngineErrorCode {
  switch ((error as { code?: unknown } | null)?.code) {
    case 'empty':
      return 'empty';
    case 'zip-no-text':
      return 'zip-without-chat';
    case 'not-text':
      return 'no-messages';
    case 'too-large':
      return 'too-large';
    default:
      return 'unreadable-file';
  }
}

export async function runAnalyze(
  core: CoreApi,
  request: AnalyzeRequest,
  emit: Emit,
  pause: Pause = noPause,
): Promise<AnalyzeResult> {
  const at = stageReporter(request.id, ANALYZE_STAGES, emit, pause);
  const messages = unpack(request.messages);

  await at('counting', messages.length);
  const stats = core.computeStats(messages, request.me ? { me: request.me } : undefined);
  const flags = core.findSafetyFlags(messages);

  return { stats, flags };
}

/** Build the narrative request for a chat: which excerpts, which numbers, which names. */
export function runPrepare(core: CoreApi, request: PrepareRequest): PrepareResult {
  const messages = unpack(request.messages);
  return {
    request: core.buildNarrativeRequest(messages, request.stats, {
      me: request.me,
      lang: request.lang,
      sendNames: request.sendNames,
    }),
  };
}

/** What a message calls for, and what would be sent to ask for replies to it. */
export function runReply(core: CoreApi, request: ReplyJobRequest): PreparedReply {
  const chat = request.chat && { messages: unpack(request.chat.messages), me: request.chat.me };
  return core.prepareReply(chat, request.input);
}

/** One chat's part of the copy, as bytes. The pieces are made one after the other, so a long
 *  chat never exists as one string. */
export function runWriteCopy(request: WriteCopyRequest): WriteCopyResult {
  const utf8 = new TextEncoder();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  for (const piece of copyChat(request.entry, request.first)) pieces.push(utf8.encode(piece));
  return { pieces };
}

/** A copy read back. Nothing in the file is trusted: numbers are counted from the messages. */
export function runReadCopy(core: CoreApi, request: ReadCopyRequest): ReadCopyResult {
  if (request.bytes.byteLength > COPY_MAX_BYTES) throw new Failure('too-large', `${request.bytes.byteLength} bytes`);
  try {
    const { chats, ...rest } = readCopy(new TextDecoder().decode(request.bytes));
    return {
      ...rest,
      chats: chats.map((entry) => {
        const messages = unpack(entry.messages);
        return {
          ...entry,
          stats: core.computeStats(messages, entry.chat.me ? { me: entry.chat.me } : undefined),
          flags: core.findSafetyFlags(messages),
        };
      }),
    };
  } catch (error) {
    throw new Failure('bad-copy', describe(error));
  }
}

/** Run one request to completion, reporting everything through `emit`. Never throws. */
export async function handleRequest(
  core: CoreApi,
  request: EngineRequest,
  emit: Emit,
  pause: Pause = noPause,
): Promise<void> {
  try {
    if (request.type === 'import') {
      emit({ type: 'imported', id: request.id, result: await runImport(core, request, emit, pause) });
    } else if (request.type === 'analyze') {
      emit({ type: 'analyzed', id: request.id, result: await runAnalyze(core, request, emit, pause) });
    } else if (request.type === 'reply') {
      emit({ type: 'replied', id: request.id, result: runReply(core, request) });
    } else if (request.type === 'write-copy') {
      emit({ type: 'copy-written', id: request.id, result: runWriteCopy(request) });
    } else if (request.type === 'read-copy') {
      emit({ type: 'copy-read', id: request.id, result: runReadCopy(core, request) });
    } else {
      emit({ type: 'prepared', id: request.id, result: runPrepare(core, request) });
    }
  } catch (error) {
    emit({ type: 'failed', id: request.id, error: toEngineError(error) });
  }
}
