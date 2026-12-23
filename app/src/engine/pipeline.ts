import type { CoreApi, Message, OpenedExport, PreparedReply, ReplyCheckResult } from '../core';
import { COPY_MAX_BYTES, copyChat, readCopy } from '../copy/format';
import { fingerprint, pack, unpack } from './compact';
import {
  ANALYZE_STAGES,
  IMPORT_STAGES,
  MAX_INPUT_BYTES,
  maxBytes,
  type AnalyzeRequest,
  type AnalyzeResult,
  type ChatColumns,
  type CheckRequest,
  type EngineError,
  type EngineErrorCode,
  type EngineEvent,
  type EngineRequest,
  type ImportInput,
  type ImportRequest,
  type MergeRequest,
  type MergeResult,
  type Opened,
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

/**
 * The one chat that is kept between jobs. The core works out a lot about a chat once and
 * remembers it with the list of messages (style, counts, ages), so the same list has to be
 * there for the next message somebody pastes: at 100,000 messages the second reply then takes
 * a tenth of the first. It is a memory, not a store: it holds one chat, and `forget` empties it.
 */
export interface Keeper {
  key?: string;
  messages?: Message[];
}

/** The job is about a chat that is not kept here, and it did not come with it. */
class NotKept extends Error {}

function chatOf({ messages, key }: ChatColumns, keeper: Keeper): Message[] {
  if (key !== undefined && keeper.key === key && keeper.messages) return keeper.messages;
  if (!messages) throw new NotKept();
  return keep(keeper, unpack(messages), key);
}

function keep(keeper: Keeper, messages: Message[], key: string | undefined): Message[] {
  if (key === undefined) forget(keeper);
  else {
    keeper.key = key;
    keeper.messages = messages;
  }
  return messages;
}

function forget(keeper: Keeper): void {
  delete keeper.key;
  delete keeper.messages;
}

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

/** What was given, small enough to go on with, in memory. */
async function load(input: ImportInput): Promise<Exclude<ImportInput, { kind: 'blob' }>> {
  const size = input.kind === 'text' ? input.text.length : input.kind === 'file' ? input.bytes.byteLength : input.blob.size;
  const most = input.kind === 'text' ? MAX_INPUT_BYTES : maxBytes(input.name);
  if (size > most) throw new Failure('too-large', `${size} is over the ${most} limit`);
  if (size === 0) throw new Failure('empty', 'nothing in it');
  if (input.kind !== 'blob') return input;
  try {
    return { kind: 'file', name: input.name, bytes: new Uint8Array(await input.blob.arrayBuffer()) };
  } catch (error) {
    // Moved, deleted, or on a drive that is not there any more.
    throw new Failure('unreadable-file', describe(error));
  }
}

/** Open a file, or read a pasted text. Counts nothing yet. */
function open(core: CoreApi, input: Exclude<ImportInput, { kind: 'blob' }>, { dateOrder, pick }: ImportRequest): OpenedExport {
  if (input.kind === 'text') {
    const parsed = core.parseChat(input.text, dateOrder ? { dateOrder } : undefined);
    return { chats: [], parsed, entryName: input.name, text: input.text };
  }
  return core.openExport(input.bytes, input.name, {
    // The limit also covers what a zip unpacks to, which can be far more than the file weighs.
    maxTextBytes: MAX_INPUT_BYTES,
    ...(dateOrder ? { dateOrder } : {}),
    ...(pick === undefined ? {} : { pick }),
  });
}

export async function runImport(
  core: CoreApi,
  request: ImportRequest,
  emit: Emit,
  pause: Pause = noPause,
  keeper: Keeper = {},
): Promise<Opened> {
  const at = stageReporter(request.id, IMPORT_STAGES, emit, pause);

  await at('reading');
  const input = await load(request.input);

  await at('parsing');
  let opened: OpenedExport;
  try {
    opened = open(core, input, request);
  } catch (error) {
    throw new Failure(classifyReadError(error), describe(error));
  }
  const { parsed, entryName, text, chats, owner } = opened;
  if (text !== undefined && text.trim() === '') throw new Failure('empty', 'no text');
  if (!parsed && chats.length > 0 && request.pick === undefined) {
    return { choose: { entryName, chats, ...(owner === undefined ? {} : { owner }) } };
  }
  if (!parsed || parsed.messages.length === 0) {
    if (text === undefined) throw new Failure('no-chats', `${chats.length} chats, none read`);
    throw new Failure('no-messages', `0 messages in ${parsed?.linesRead ?? 0} lines`);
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
  const messages = pack(parsed.messages);
  // "Which one is you?" comes next, and counts the same messages again.
  keep(keeper, parsed.messages, fingerprint(messages));

  return {
    chat: {
      entryName,
      source: parsed.source,
      dateOrder: parsed.dateOrder,
      dateOrderDecided: parsed.dateOrderDecided,
      linesRead: parsed.linesRead,
      linesUnparsed: parsed.linesUnparsed,
      participants,
      messages,
      stats,
      flags,
      ...(parsed.dateOrderDecided || text === undefined ? {} : { text }),
      ...(owner === undefined ? {} : { owner }),
    },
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
    case 'needs-json':
      return 'needs-json';
    default:
      return 'unreadable-file';
  }
}

export async function runAnalyze(
  core: CoreApi,
  request: AnalyzeRequest,
  emit: Emit,
  pause: Pause = noPause,
  keeper: Keeper = {},
): Promise<AnalyzeResult> {
  const at = stageReporter(request.id, ANALYZE_STAGES, emit, pause);
  const messages = chatOf(request, keeper);

  await at('counting', messages.length);
  const stats = core.computeStats(messages, request.me ? { me: request.me } : undefined);
  const flags = core.findSafetyFlags(messages);

  return { stats, flags };
}

/** Build the narrative request for a chat: which excerpts, which numbers, which names. */
export function runPrepare(core: CoreApi, request: PrepareRequest, keeper: Keeper = {}): PrepareResult {
  const messages = chatOf(request, keeper);
  return {
    request: core.buildNarrativeRequest(messages, request.stats, {
      me: request.me,
      lang: request.lang,
      sendNames: request.sendNames,
    }),
  };
}

/** What a message calls for, and what would be sent to ask for replies to it. */
export function runReply(core: CoreApi, request: ReplyJobRequest, keeper: Keeper = {}): PreparedReply {
  const chat = request.me === null ? null : { messages: chatOf(request, keeper), me: request.me };
  return core.prepareReply(chat, request.input);
}

/** What a model answered, checked against the request it answers; what passed, in order. */
export function runCheck(core: CoreApi, { raw, request, thumbs }: CheckRequest): ReplyCheckResult {
  const checked = core.checkReplies(raw, request);
  return { ...checked, options: core.rankReplies(checked.options, request, thumbs) };
}

/** A newer export put together with the stored chat, and everything counted again. */
export async function runMerge(core: CoreApi, request: MergeRequest, emit: Emit, pause: Pause = noPause, keeper: Keeper = {}): Promise<MergeResult> {
  const at = stageReporter(request.id, ANALYZE_STAGES, emit, pause);
  const stored = chatOf(request, keeper);
  const { messages: all, ...counts } = core.mergeChats(stored, unpack(request.newer));
  await at('counting', all.length);
  const stats = core.computeStats(all, request.me === null ? undefined : { me: request.me });
  const flags = core.findSafetyFlags(all);
  const messages = pack(all);
  keep(keeper, all, fingerprint(messages));
  return { messages, participants: core.participants(all), stats, flags, ...counts };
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

/** Run one request to completion, reporting everything through `emit`. Never throws. The host
 *  hands in the same `keeper` every time; without one, nothing is kept. */
export async function handleRequest(
  core: CoreApi,
  request: EngineRequest,
  emit: Emit,
  pause: Pause = noPause,
  keeper: Keeper = {},
): Promise<void> {
  const { id } = request;
  const kept = () => (keeper.key === undefined ? {} : { kept: keeper.key });
  try {
    switch (request.type) {
      case 'import': {
        const result = await runImport(core, request, emit, pause, keeper);
        return emit({ type: 'imported', id, result, ...kept() });
      }
      case 'analyze': {
        const result = await runAnalyze(core, request, emit, pause, keeper);
        return emit({ type: 'analyzed', id, result, ...kept() });
      }
      case 'merge': {
        const result = await runMerge(core, request, emit, pause, keeper);
        return emit({ type: 'merged', id, result, ...kept() });
      }
      case 'prepare': {
        const result = runPrepare(core, request, keeper);
        return emit({ type: 'prepared', id, result, ...kept() });
      }
      case 'reply': {
        const result = runReply(core, request, keeper);
        return emit({ type: 'replied', id, result, ...kept() });
      }
      case 'check':
        return emit({ type: 'checked', id, result: runCheck(core, request) });
      case 'write-copy':
        return emit({ type: 'copy-written', id, result: runWriteCopy(request) });
      case 'read-copy':
        return emit({ type: 'copy-read', id, result: runReadCopy(core, request) });
      case 'forget':
        return forget(keeper);
    }
  } catch (error) {
    if (error instanceof NotKept) emit({ type: 'need', id });
    else emit({ type: 'failed', id, error: toEngineError(error) });
  }
}
