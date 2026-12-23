import type { CopyChat } from '../copy/format';
import type { PreparedReply, ReplyCheckResult } from '../core';
import { keyOf, type CompactMessages } from './compact';
import {
  EngineFailure,
  isEngineEvent,
  type AnalyzeResult,
  type ChatColumns,
  type CheckRequest,
  type EngineEvent,
  type EngineRequest,
  type ImportInput,
  type MergeRequest,
  type MergeResult,
  type Opened,
  type PrepareRequest,
  type PrepareResult,
  type ReadCopyResult,
  type ReplyJobRequest,
  type Stage,
  type WriteCopyResult,
} from './protocol';

// The page's side of the engine. It prefers a Web Worker and falls back to running the same
// pipeline on the page when a worker cannot start (blocked by a policy, unsupported in a
// WebView, script failed to load). Callers never see the difference except through `mode`.

/** The part of a Worker the client uses; lets tests drive it with a fake. */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  addEventListener(type: 'error' | 'messageerror', listener: (event: unknown) => void): void;
}

/** Runs one request on the page; resolves when the final event has been emitted. */
export type LocalRunner = (
  request: EngineRequest,
  emit: (event: EngineEvent) => void,
  pause: () => Promise<void>,
) => Promise<void>;

export interface EngineOptions {
  /** Start the worker. May throw, or be absent where workers do not exist. */
  spawn?: () => WorkerLike;
  /** Load the in-process pipeline (a dynamic import, so its code is fetched only if needed). */
  loadLocal: () => Promise<LocalRunner>;
  /** How long to wait for the worker's `ready` before falling back. */
  readyTimeoutMs?: number;
}

export interface Progress {
  stage: Stage;
  step: number;
  steps: number;
  /** How many messages have been read, once that is known. */
  messages?: number;
}

export interface JobOptions {
  onProgress?: (progress: Progress) => void;
}

export type EngineMode = 'worker' | 'in-process';

export interface Engine {
  /** Open a file or read a pasted text: a chat, or the chats to choose from. Then ask again
   *  with the same input and `pick`. */
  importChat(input: ImportInput, options?: JobOptions & { dateOrder?: 'dmy' | 'mdy'; pick?: string }): Promise<Opened>;
  analyze(messages: CompactMessages, me: string | null, options?: JobOptions): Promise<AnalyzeResult>;
  /** Work out exactly what would be sent to the narrator. Sends nothing. */
  prepare(input: Whole<PrepareRequest>): Promise<PrepareResult>;
  /** Work out whether to stop, and if not, exactly what would be sent to ask for replies. Sends
   *  nothing. */
  reply(input: { chat: { messages: CompactMessages; me: string } | null; input: ReplyJobRequest['input'] }): Promise<PreparedReply>;
  /** Check a model's answer and put what passed in order. Nothing of it may be shown before. */
  check(input: Omit<CheckRequest, 'type' | 'id'>): Promise<ReplyCheckResult>;
  /** Put a newer export of a stored chat together with it. Stores nothing. */
  merge(input: { stored: CompactMessages; newer: CompactMessages; me: string | null }, options?: JobOptions): Promise<MergeResult>;
  /** One chat's part of a copy of the data, as bytes to put in a file. */
  writeCopy(entry: CopyChat, first: boolean): Promise<WriteCopyResult>;
  /** A copy read back and checked. Rejects with 'bad-copy' when it cannot be used. */
  readCopy(bytes: Uint8Array): Promise<ReadCopyResult>;
  /** Empty the memory of the last chat: call it when a chat, or everything, is deleted. */
  forget(): void;
  /** Where jobs run: 'worker' until one turns out not to start or dies. */
  readonly mode: EngineMode;
  dispose(): void;
}

/** A request as callers write it: always with the messages. What is sent may do without. */
type Whole<T extends ChatColumns> = Omit<T, 'type' | 'id' | 'key' | 'messages'> & { messages: CompactMessages };

interface Job {
  request: EngineRequest;
  resolve: (value: never) => void;
  reject: (reason: unknown) => void;
  onProgress?: (progress: Progress) => void;
}

/** Yield to the event loop so the browser can paint between stages. */
const macrotask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function createEngine(options: EngineOptions): Engine {
  const jobs = new Map<number, Job>();
  let nextId = 1;
  /** Started with the first job and not before: most visits only look at what is stored, and a
   *  page that is left while its worker is still loading makes Firefox report an error. */
  let started = false;
  let worker: WorkerLike | null = null;
  let ready = false;
  let readyTimer: ReturnType<typeof setTimeout> | null = null;
  let local: Promise<LocalRunner> | null = null;
  let disposed = false;
  /** The chat the worker said it keeps. */
  let kept: string | undefined;

  /** Post a job to the worker, without the messages when it has them. If the worker dies, the
   *  job still holds the whole request and is run again from that. */
  function post(to: WorkerLike, request: EngineRequest, whole = false): void {
    if (!whole && 'key' in request && request.key !== undefined && request.key === kept) {
      const { messages: _here, ...light } = request;
      to.postMessage(light);
    } else to.postMessage(request);
  }

  function onEvent(event: EngineEvent): void {
    if (event.type === 'ready') {
      ready = true;
      if (readyTimer) clearTimeout(readyTimer);
      readyTimer = null;
      return;
    }
    const job = jobs.get(event.id);
    if (!job) return;
    if (event.type === 'progress') {
      job.onProgress?.({
        stage: event.stage,
        step: event.step,
        steps: event.steps,
        ...(event.messages === undefined ? {} : { messages: event.messages }),
      });
      return;
    }
    if (event.type === 'need') {
      kept = undefined;
      try {
        if (worker) post(worker, job.request, true);
      } catch {
        fallBack();
      }
      return;
    }
    jobs.delete(event.id);
    if (worker && 'kept' in event) kept = event.kept;
    if (event.type === 'failed') job.reject(new EngineFailure(event.error));
    // A whole chat was taken over: the page gets to draw before anything is done with it.
    else if (worker && (event.type === 'imported' || event.type === 'merged')) setTimeout(() => job.resolve(event.result as never), 0);
    else job.resolve(event.result as never);
  }

  function runLocally(job: Job): void {
    local ??= options.loadLocal();
    local
      .then((run) => run(job.request, onEvent, macrotask))
      .catch((error: unknown) => {
        if (!jobs.delete(job.request.id)) return;
        job.reject(new EngineFailure({ code: 'unknown', detail: String(error) }));
      });
  }

  /** Give up on the worker and rerun whatever was waiting on it, on the page. */
  function fallBack(): void {
    if (!worker) return;
    const dead = worker;
    worker = null;
    kept = undefined;
    ready = false;
    if (readyTimer) clearTimeout(readyTimer);
    readyTimer = null;
    try {
      dead.terminate();
    } catch {
      // Already gone.
    }
    for (const job of jobs.values()) runLocally(job);
  }

  function start(): void {
    if (started) return;
    started = true;
    if (!options.spawn) return;
    try {
      const w = options.spawn();
      worker = w;
      w.addEventListener('message', (event) => {
        if (worker === w && isEngineEvent(event.data)) onEvent(event.data);
      });
      w.addEventListener('error', () => {
        if (worker === w) fallBack();
      });
      w.addEventListener('messageerror', () => {
        if (worker === w) fallBack();
      });
      readyTimer = setTimeout(() => {
        if (worker === w && !ready) fallBack();
      }, options.readyTimeoutMs ?? 4000);
    } catch {
      worker = null;
    }
  }

  function submit<T>(build: (id: number) => EngineRequest, onProgress?: Job['onProgress']): Promise<T> {
    if (disposed) return Promise.reject(new EngineFailure({ code: 'unknown', detail: 'engine disposed' }));
    return new Promise<T>((resolve, reject) => {
      const request = build(nextId++);
      const job: Job = { request, resolve: resolve as Job['resolve'], reject, onProgress };
      jobs.set(request.id, job);
      start();
      if (!worker) {
        runLocally(job);
        return;
      }
      try {
        // Copied, not transferred: if the worker dies we still hold the input to rerun it.
        post(worker, request);
      } catch {
        fallBack();
      }
    });
  }

  /** The columns of a chat with their fingerprint. */
  function columns(messages: CompactMessages): ChatColumns {
    const key = keyOf(messages);
    return key === undefined ? { messages } : { messages, key };
  }

  return {
    importChat: (input, o) =>
      submit<Opened>(
        (id) => ({
          type: 'import',
          id,
          input,
          ...(o?.dateOrder ? { dateOrder: o.dateOrder } : {}),
          ...(o?.pick === undefined ? {} : { pick: o.pick }),
        }),
        o?.onProgress,
      ),
    analyze: (messages, me, o) =>
      submit<AnalyzeResult>((id) => ({ type: 'analyze', id, ...columns(messages), me }), o?.onProgress),
    prepare: ({ messages, ...input }) => submit<PrepareResult>((id) => ({ type: 'prepare', id, ...columns(messages), ...input })),
    reply: ({ chat, input }) => submit<PreparedReply>((id) => ({ type: 'reply', id, ...(chat ? columns(chat.messages) : {}), me: chat?.me ?? null, input })),
    check: (input) => submit<ReplyCheckResult>((id) => ({ type: 'check', id, ...input })),
    merge: ({ stored, newer, me }, o) => submit<MergeResult>((id): MergeRequest => ({ type: 'merge', id, ...columns(stored), newer, me }), o?.onProgress),
    forget() {
      kept = undefined;
      const request: EngineRequest = { type: 'forget', id: nextId++ };
      if (worker) worker.postMessage(request);
      // On the page there is only something to forget once the pipeline was loaded.
      else void local?.then((run) => run(request, onEvent, macrotask)).catch(() => undefined);
    },
    writeCopy: (entry, first) => submit<WriteCopyResult>((id) => ({ type: 'write-copy', id, entry, first })),
    readCopy: (bytes) => submit<ReadCopyResult>((id) => ({ type: 'read-copy', id, bytes })),
    get mode(): EngineMode {
      return worker || (!started && options.spawn) ? 'worker' : 'in-process';
    },
    dispose() {
      disposed = true;
      if (readyTimer) clearTimeout(readyTimer);
      readyTimer = null;
      const w = worker;
      worker = null;
      try {
        w?.terminate();
      } catch {
        // Already gone.
      }
      for (const job of jobs.values()) job.reject(new EngineFailure({ code: 'unknown', detail: 'engine disposed' }));
      jobs.clear();
    },
  };
}
