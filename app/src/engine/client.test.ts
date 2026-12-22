import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine, type LocalRunner, type Progress, type WorkerLike } from './client';
import { handleRequest } from './pipeline';
import { EngineFailure, isEngineRequest, type EngineEvent } from './protocol';
import { CHAT_TEXT, standInCore } from './stand-in-core.test-util';

/** A worker that runs the real pipeline with the stand-in core, like worker.ts does. */
class FakeWorker implements WorkerLike {
  posted: unknown[] = [];
  terminated = false;
  private listeners = new Map<string, ((event: never) => void)[]>();

  constructor(private readonly behaviour: 'works' | 'silent' | 'dies-on-load' | 'dies-on-message' = 'works') {
    if (behaviour === 'works' || behaviour === 'dies-on-message') queueMicrotask(() => this.emit({ type: 'ready' }));
    if (behaviour === 'dies-on-load') queueMicrotask(() => this.fire('error', new Event('error')));
  }

  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  private fire(type: string, event: unknown): void {
    if (this.terminated) return;
    for (const l of this.listeners.get(type) ?? []) l(event as never);
  }

  emit(data: EngineEvent): void {
    this.fire('message', { data });
  }

  postMessage(message: unknown): void {
    this.posted.push(message);
    if (this.behaviour === 'dies-on-message') {
      queueMicrotask(() => this.fire('error', new Event('error')));
      return;
    }
    if (this.behaviour !== 'works' || !isEngineRequest(message)) return;
    void handleRequest(standInCore, structuredClone(message), (e) => this.emit(e));
  }

  terminate(): void {
    this.terminated = true;
  }
}

const localRunner: LocalRunner = (request, emit, pause) => handleRequest(standInCore, request, emit, pause);
const textInput = { kind: 'text' as const, name: 'pasted', text: CHAT_TEXT };

afterEach(() => {
  vi.useRealTimers();
});

describe('engine client with a working worker', () => {
  it('imports through the worker and reports progress', async () => {
    const worker = new FakeWorker();
    const loadLocal = vi.fn(async () => localRunner);
    const engine = createEngine({ spawn: () => worker, loadLocal });
    const seen: Progress[] = [];
    const result = await engine.importChat(textInput, { onProgress: (p) => seen.push(p) });
    expect(result.participants.map((p) => p.name)).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(seen.map((p) => p.stage)).toEqual(['reading', 'parsing', 'counting']);
    expect(engine.mode).toBe('worker');
    expect(loadLocal).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('analyzes what it imported', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const imported = await engine.importChat(textInput);
    const analyzed = await engine.analyze(imported.messages, 'Maya Ortiz');
    expect(analyzed.stats.people.B).toBe('Maya Ortiz');
    expect(analyzed.stats.totals.messages).toBe(3);
    engine.dispose();
  });

  it('prepares the narrative request through the worker', async () => {
    const worker = new FakeWorker();
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const { messages } = await engine.importChat(textInput);
    const { stats } = await engine.analyze(messages, 'Leo Brandt');
    const { request } = await engine.prepare({ messages, stats, me: 'Leo Brandt', lang: 'es', sendNames: false });
    expect(request).toMatchObject({ v: 1, lang: 'es', names: { you: 'You', them: 'Them' } });
    expect(worker.posted.at(-1)).toMatchObject({ type: 'prepare', lang: 'es', sendNames: false });
    expect(engine.mode).toBe('worker');
  });

  it('rejects with a coded EngineFailure when the job fails', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const error = await engine.importChat({ kind: 'text', name: 'x', text: 'no chat here' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EngineFailure);
    expect((error as EngineFailure).code).toBe('no-messages');
    engine.dispose();
  });

  it('keeps concurrent jobs apart by id', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const [good, bad] = await Promise.allSettled([
      engine.importChat(textInput),
      engine.importChat({ kind: 'text', name: 'x', text: '2025-01-10T11:11:00|Solo|hi' }),
    ]);
    expect(good.status).toBe('fulfilled');
    expect(bad.status === 'rejected' && (bad.reason as EngineFailure).code).toBe('one-person');
    engine.dispose();
  });

  it('ignores messages that are not engine events', async () => {
    const worker = new FakeWorker();
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const pending = engine.importChat(textInput);
    worker.emit({ type: 'hot-update' } as unknown as EngineEvent);
    await expect(pending).resolves.toBeDefined();
    engine.dispose();
  });
});

describe('engine client fallback', () => {
  it('runs in-process when there is no Worker at all', async () => {
    const engine = createEngine({ loadLocal: async () => localRunner });
    expect(engine.mode).toBe('in-process');
    const seen: string[] = [];
    const result = await engine.importChat(textInput, { onProgress: (p) => seen.push(p.stage) });
    expect(result.messages.ts).toHaveLength(3);
    expect(seen).toEqual(['reading', 'parsing', 'counting']);
  });

  it('runs in-process when starting the worker throws', async () => {
    const engine = createEngine({
      spawn: () => {
        throw new DOMException('blocked by policy', 'SecurityError');
      },
      loadLocal: async () => localRunner,
    });
    expect(engine.mode).toBe('in-process');
    await expect(engine.importChat(textInput)).resolves.toBeDefined();
  });

  it('reruns a waiting job in-process when the worker script fails to load', async () => {
    const worker = new FakeWorker('dies-on-load');
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const result = await engine.importChat(textInput);
    expect(result.participants).toHaveLength(2);
    expect(engine.mode).toBe('in-process');
    expect(worker.terminated).toBe(true);
  });

  it('reruns the job in-process when the worker dies mid-job', async () => {
    const worker = new FakeWorker('dies-on-message');
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    await expect(engine.importChat(textInput)).resolves.toBeDefined();
    expect(engine.mode).toBe('in-process');
  });

  it('falls back when the worker never says ready', async () => {
    vi.useFakeTimers();
    const worker = new FakeWorker('silent');
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner, readyTimeoutMs: 500 });
    const pending = engine.importChat(textInput);
    await vi.advanceTimersByTimeAsync(600);
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toBeDefined();
    expect(engine.mode).toBe('in-process');
    expect(worker.terminated).toBe(true);
  });

  it('uses the page for later jobs too once it has fallen back', async () => {
    const loadLocal = vi.fn(async () => localRunner);
    const engine = createEngine({ spawn: () => new FakeWorker('dies-on-load'), loadLocal });
    const imported = await engine.importChat(textInput);
    await engine.analyze(imported.messages, null);
    expect(loadLocal).toHaveBeenCalledTimes(1);
  });

  it('rejects, not hangs, when the in-process code cannot be loaded either', async () => {
    const engine = createEngine({ loadLocal: () => Promise.reject(new Error('offline')) });
    const error = await engine.importChat(textInput).catch((e: unknown) => e);
    expect((error as EngineFailure).code).toBe('unknown');
  });
});

describe('engine client disposal', () => {
  it('terminates the worker and rejects what was pending', async () => {
    const worker = new FakeWorker('silent');
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const pending = engine.importChat(textInput);
    engine.dispose();
    await expect(pending).rejects.toBeInstanceOf(EngineFailure);
    expect(worker.terminated).toBe(true);
    await expect(engine.importChat(textInput)).rejects.toBeInstanceOf(EngineFailure);
  });
});
