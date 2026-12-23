import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine, type LocalRunner, type Progress, type WorkerLike } from './client';
import { pack, textsOf } from './compact';
import { handleRequest, type Keeper } from './pipeline';
import { EngineFailure, isEngineRequest, type EngineEvent } from './protocol';
import { CHAT_TEXT, chatIn, standInCore } from './stand-in-core.test-util';

/** A worker that runs the real pipeline with the stand-in core, like worker.ts does. */
class FakeWorker implements WorkerLike {
  posted: unknown[] = [];
  terminated = false;
  /** What this worker remembers between jobs. */
  keeper: Keeper = {};
  core = standInCore;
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
    void handleRequest(this.core, structuredClone(message), (e) => this.emit(e), undefined, this.keeper);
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
  it('starts it with the first job, once: a page that only shows what is stored loads none', async () => {
    const spawn = vi.fn(() => new FakeWorker());
    const engine = createEngine({ spawn, loadLocal: async () => localRunner });
    engine.forget();
    expect(spawn).not.toHaveBeenCalled();
    expect(engine.mode).toBe('worker');
    await Promise.all([engine.importChat(textInput), engine.importChat(textInput)]);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(engine.mode).toBe('worker');
  });

  it('imports through the worker and reports progress', async () => {
    const worker = new FakeWorker();
    const loadLocal = vi.fn(async () => localRunner);
    const engine = createEngine({ spawn: () => worker, loadLocal });
    const seen: Progress[] = [];
    const result = chatIn(await engine.importChat(textInput, { onProgress: (p) => seen.push(p) }));
    expect(result.participants.map((p) => p.name)).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(seen.map((p) => p.stage)).toEqual(['reading', 'parsing', 'counting']);
    expect(engine.mode).toBe('worker');
    expect(loadLocal).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('analyzes what it imported', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const imported = chatIn(await engine.importChat(textInput));
    const analyzed = await engine.analyze(imported.messages, 'Maya Ortiz');
    expect(analyzed.stats.people.B).toBe('Maya Ortiz');
    expect(analyzed.stats.totals.messages).toBe(3);
    engine.dispose();
  });

  it('prepares the narrative request through the worker', async () => {
    const worker = new FakeWorker();
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const { messages } = chatIn(await engine.importChat(textInput));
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
    const result = chatIn(await engine.importChat(textInput, { onProgress: (p) => seen.push(p.stage) }));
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
    await expect(engine.importChat(textInput)).resolves.toBeDefined();
    expect(engine.mode).toBe('in-process');
  });

  it('reruns a waiting job in-process when the worker script fails to load', async () => {
    const worker = new FakeWorker('dies-on-load');
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const result = chatIn(await engine.importChat(textInput));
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
    const imported = chatIn(await engine.importChat(textInput));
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

describe('the chat the worker keeps', () => {
  const ask = { incoming: 'pasta tonight?', vibe: 'usual' as const, lang: 'en' as const };
  async function open() {
    const worker = new FakeWorker();
    const loadLocal = vi.fn(async () => localRunner);
    const engine = createEngine({ spawn: () => worker, loadLocal });
    const { messages } = chatIn(await engine.importChat(textInput));
    return { worker, loadLocal, engine, messages, last: () => worker.posted.at(-1) as { type: string; messages?: unknown; key?: string } };
  }

  it('is not sent again, neither after an import nor for the next question', async () => {
    const { engine, messages, last } = await open();
    const whole = createEngine({ loadLocal: async () => localRunner });
    expect(await engine.analyze(messages, 'Leo Brandt')).toEqual(await whole.analyze(messages, 'Leo Brandt'));
    expect(last()).toMatchObject({ type: 'analyze', me: 'Leo Brandt' });
    expect(last().messages).toBeUndefined();
    const chat = { messages, me: 'Leo Brandt' };
    expect(await engine.reply({ chat, input: ask })).toEqual(await whole.reply({ chat, input: ask }));
    expect(last().messages).toBeUndefined();
  });
  it('is the very same list, so that what the core knows about it is not worked out again', async () => {
    const { engine, worker, messages } = await open();
    const lists: unknown[] = [];
    worker.core = { ...standInCore, prepareReply: (chat, input) => (lists.push(chat?.messages), standInCore.prepareReply(chat, input)) };
    for (let i = 0; i < 2; i++) await engine.reply({ chat: { messages, me: 'Leo Brandt' }, input: ask });
    expect(lists[0]).toBe(lists[1]);
  });
  it('is never mistaken for another one: a chat with one more message is sent', async () => {
    const { engine, messages, last } = await open();
    const more = pack([...standInCore.parseChat(CHAT_TEXT).messages, { ts: Date.UTC(2025, 0, 12), iso: '2025-01-12T00:00:00', sender: 'Leo Brandt', text: 'yes', kind: 'text' }]);
    expect((await engine.analyze(more, null)).stats.totals.messages).toBe(4);
    expect(last().messages).toBeDefined();
    expect((await engine.analyze(messages, null)).stats.totals.messages).toBe(3);
    expect(last().messages).toBeDefined();
  });
  it('is asked for when the worker has lost it, and nobody notices', async () => {
    const { engine, worker, messages } = await open();
    worker.keeper = {};
    const before = worker.posted.length;
    expect((await engine.analyze(messages, 'Leo Brandt')).stats.totals.messages).toBe(3);
    const [light, whole] = worker.posted.slice(before) as { messages?: unknown }[];
    expect(light!.messages).toBeUndefined();
    expect(whole!.messages).toBeDefined();
  });
  it('is gone after forget, in the worker and in what the page believes', async () => {
    const { engine, worker, messages, last } = await open();
    engine.forget();
    await Promise.resolve();
    expect(worker.keeper).toEqual({});
    await engine.analyze(messages, null);
    expect(last().messages).toBeDefined();
  });
  it('does not matter when the worker dies: the job holds the whole chat', async () => {
    const { engine, worker, messages, loadLocal } = await open();
    const posted = vi.spyOn(worker, 'postMessage').mockImplementation(() => { throw new Error('gone'); });
    expect((await engine.analyze(messages, 'Leo Brandt')).stats.totals.messages).toBe(3);
    expect(posted).toHaveBeenCalledTimes(1);
    expect(loadLocal).toHaveBeenCalledTimes(1);
    expect(engine.mode).toBe('in-process');
    engine.forget();
  });
});

describe('a file with several chats, a newer export, and an answer to check', () => {
  const file = (text: string) => ({ kind: 'file' as const, name: 'instagram.json', bytes: new TextEncoder().encode(text) });
  const TWO = `== Maya ==\n${CHAT_TEXT}\n== Ren ==\n2025-02-01T10:00:00|Ren|yo\n2025-02-01T10:01:00|Leo Brandt|yo`;
  it('asks which, then reads the one that was picked', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const opened = await engine.importChat(file(TWO));
    expect(opened).toMatchObject({ choose: { entryName: 'instagram.json', owner: 'Leo Brandt', chats: [{ id: 'Maya', messages: 3 }, { id: 'Ren', messages: 2 }] } });
    const chat = chatIn(await engine.importChat(file(TWO), { pick: 'Ren' }));
    expect(chat).toMatchObject({ owner: 'Leo Brandt', participants: [{ name: 'Ren', count: 1 }, { name: 'Leo Brandt', count: 1 }] });
    await expect(engine.importChat(file(TWO), { pick: 'nobody' })).rejects.toMatchObject({ code: 'no-chats' });
  });
  it('merges, counts for the same "you", and keeps the whole for the next job', async () => {
    const worker = new FakeWorker();
    const engine = createEngine({ spawn: () => worker, loadLocal: async () => localRunner });
    const stored = chatIn(await engine.importChat(textInput)).messages;
    const newer = chatIn(await engine.importChat({ kind: 'text', name: 'x', text: `${CHAT_TEXT.split('\n').slice(1).join('\n')}\n2025-01-12T09:00:00|Leo Brandt|yes!` })).messages;
    const merged = await engine.merge({ stored, newer, me: 'Leo Brandt' });
    expect(merged).toMatchObject({ added: 1, already: 2, changed: 0, clockShift: 0, participants: [{ name: 'Maya Ortiz', count: 2 }, { name: 'Leo Brandt', count: 2 }] });
    expect(merged.stats.people.B).toBe('Leo Brandt');
    expect(merged.stats.totals.messages).toBe(4);
    expect(textsOf(merged.messages)).toEqual(['hiii', 'ya', 'pasta?', 'yes!']);
    await engine.analyze(merged.messages, 'Leo Brandt');
    expect((worker.posted.at(-1) as { messages?: unknown }).messages).toBeUndefined();
  });
  it('checks an answer in the worker: what is not one is refused, and never throws', async () => {
    const engine = createEngine({ spawn: () => new FakeWorker(), loadLocal: async () => localRunner });
    const request = { v: 1 as const, lang: 'en' as const, replyLang: 'en' as const, vibe: 'usual' as const, incoming: { text: 'how was your day?' }, care: [] };
    const option = (text: string) => ({ text, why: 'It answers what they asked.', basis: [{ kind: 'incoming', text: 'how was your day' }] });
    for (const raw of [null, 'x', { v: 1 }, [], undefined]) expect(await engine.check({ raw, request, thumbs: [] })).toMatchObject({ ok: false, options: [] });
    const raw = { v: 1, lang: 'en', stop: 'none', options: [option('pretty long, tell me about yours'), option('see you at 19:45')] };
    expect(await engine.check({ raw, request, thumbs: [] })).toMatchObject({ ok: true, options: [{ text: 'pretty long, tell me about yours' }], rejected: [{ index: 1, reason: 'number' }] });
  });
});
