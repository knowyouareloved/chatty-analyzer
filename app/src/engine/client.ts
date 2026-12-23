import type { CopyChat } from '../copy/format';
import type { PreparedReply } from '../core';
import type { CompactMessages } from './compact';
import {
  EngineFailure,
  isEngineEvent,
  type AnalyzeResult,
  type EngineEvent,
  type EngineRequest,
  type ImportInput,
  type ImportResult,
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
  importChat(input: ImportInput, options?: JobOptions & { dateOrder?: 'dmy' | 'mdy' }): Promise<ImportResult>;
  analyze(messages: CompactMessages, me: string | null, options?: JobOptions): Promise<AnalyzeResult>;
  /** Work out exactly what would be sent to the narrator. Sends nothing. */
  prepare(input: Omit<PrepareRequest, 'type' | 'id'>): Promise<PrepareResult>;
  /** Work out whether to stop, and if not, exactly what would be sent to ask for replies. Sends
   *  nothing. */
  reply(input: Omit<ReplyJobRequest, 'type' | 'id'>): Promise<PreparedReply>;
  /** One chat's part of a copy of the data, as bytes to put in a file. */
  writeCopy(entry: CopyChat, first: boolean): Promise<WriteCopyResult>;
  /** A copy read back and checked. Rejects with 'bad-copy' when it cannot be used. */
  readCopy(bytes: Uint8Array): Promise<ReadCopyResult>;
  /** Where jobs run right now. Starts as 'worker' when one could be spawned. */
  readonly mode: EngineMode;
  dispose(): void;
}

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
  let worker: WorkerLike | null = null;
  let ready = false;
  let readyTimer: ReturnType<typeof setTimeout> | null = null;
  let local: Promise<LocalRunner> | null = null;
  let disposed = false;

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
    jobs.delete(event.id);
    if (event.type === 'failed') job.reject(new EngineFailure(event.error));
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
      if (!worker) {
        runLocally(job);
        return;
      }
      try {
        // Copied, not transferred: if the worker dies we still hold the input to rerun it.
        worker.postMessage(request);
      } catch {
        fallBack();
      }
    });
  }

  start();

  return {
    importChat: (input, o) =>
      submit<ImportResult>(
        (id) => ({ type: 'import', id, input, ...(o?.dateOrder ? { dateOrder: o.dateOrder } : {}) }),
        o?.onProgress,
      ),
    analyze: (messages, me, o) =>
      submit<AnalyzeResult>((id) => ({ type: 'analyze', id, messages, me }), o?.onProgress),
    prepare: (input) => submit<PrepareResult>((id) => ({ type: 'prepare', id, ...input })),
    reply: (input) => submit<PreparedReply>((id) => ({ type: 'reply', id, ...input })),
    writeCopy: (entry, first) => submit<WriteCopyResult>((id) => ({ type: 'write-copy', id, entry, first })),
    readCopy: (bytes) => submit<ReadCopyResult>((id) => ({ type: 'read-copy', id, bytes })),
    get mode(): EngineMode {
      return worker ? 'worker' : 'in-process';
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
