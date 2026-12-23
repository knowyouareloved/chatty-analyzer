import { IDBObjectStore } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { textsOf } from '../engine/compact';
import { EngineFailure, MAX_INPUT_BYTES, MAX_ZIP_BYTES } from '../engine/protocol';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import { testEngine, testServices } from '../test/app';
import { describeProblem, importAndStore, inputFromFile, SaveFailure } from './importChat';

const text = { kind: 'text' as const, name: 'pasted.txt', text: CHAT_TEXT };

describe('importAndStore', () => {
  it('stores the chat, its messages and its first stats', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    expect(chat).toMatchObject({
      fileName: 'pasted.txt',
      sample: false,
      me: null,
      meAnswered: false,
      messageCount: 3,
      firstIso: '2025-01-10T11:11:00',
      lastIso: '2025-01-11T09:00:00',
    });
    expect(chat.participants.map((p) => p.name)).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(await services.storage.getChat(chat.id)).toEqual(chat);
    expect(textsOf((await services.storage.getMessages(chat.id))!)).toEqual(['hiii', 'ya', 'pasta?']);
    expect((await services.storage.getStats(chat.id))?.me).toBeNull();
    expect(await services.storage.getRawText(chat.id)).toBeUndefined();
  });

  it('marks the sample chat as a sample', async () => {
    const services = testServices();
    const chat = await importAndStore(services, text, { sample: true });
    expect(chat?.sample).toBe(true);
  });

  it('keeps the text when the date order is undecided', async () => {
    const core = { ...standInCore, parseChat: (t: string) => ({ ...standInCore.parseChat(t), dateOrderDecided: false }) };
    const services = testServices({ engine: testEngine(core) });
    const chat = (await importAndStore(services, text))!;
    expect(chat.dateOrderDecided).toBe(false);
    expect(await services.storage.getRawText(chat.id)).toBe(CHAT_TEXT);
  });

  it('reports progress', async () => {
    const stages: string[] = [];
    await importAndStore(testServices(), text, { onProgress: (p) => stages.push(p.stage) });
    expect(stages).toEqual(['reading', 'parsing', 'counting']);
  });

  it('stores nothing when cancelled while reading', async () => {
    const services = testServices();
    const chat = await importAndStore(services, text, { cancelled: () => true });
    expect(chat).toBeNull();
    expect(await services.storage.listChats()).toEqual([]);
  });

  it('stores nothing when the file is not a chat', async () => {
    const services = testServices();
    await expect(importAndStore(services, { ...text, text: 'shopping list' })).rejects.toBeInstanceOf(EngineFailure);
    expect(await services.storage.listChats()).toEqual([]);
  });

  it('leaves no half-stored chat behind when saving fails', async () => {
    const services = testServices();
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, ...rest) {
      if (this.name === 'stats') throw new DOMException('full', 'QuotaExceededError');
      return real.call(this, value, ...rest);
    };
    try {
      await expect(importAndStore(services, text)).rejects.toBeInstanceOf(SaveFailure);
    } finally {
      IDBObjectStore.prototype.put = real;
    }
    expect(await services.storage.listChats()).toEqual([]);
  });
});

describe('inputFromFile', () => {
  it('hands the file over as it is, with its name', () => {
    const file = new File([CHAT_TEXT], 'WhatsApp Chat - Leo.txt');
    expect(inputFromFile(file)).toEqual({ kind: 'blob', name: 'WhatsApp Chat - Leo.txt', blob: file });
  });

  it('refuses a file over the limit without reading it; a zip may carry photos along', () => {
    const file = (name: string, size: number) => ({ name, size, arrayBuffer: vi.fn() }) as unknown as File;
    const big = file('chat.txt', MAX_INPUT_BYTES + 1);
    expect(() => inputFromFile(big)).toThrow(expect.objectContaining({ code: 'too-large' }));
    expect(big.arrayBuffer).not.toHaveBeenCalled();
    expect(inputFromFile(file('chat.zip', MAX_INPUT_BYTES + 1)).kind).toBe('blob');
    expect(() => inputFromFile(file('chat.zip', MAX_ZIP_BYTES + 1))).toThrow(EngineFailure);
  });
});

describe('describeProblem', () => {
  const fail = (code: EngineFailure['code'], people?: number) => new EngineFailure({ code, detail: '', people });

  it.each([
    ['no-messages', 'err.notchat.title', 'err.notchat.body'],
    ['zip-without-chat', 'err.zip.title', 'err.zip.body'],
    ['one-person', 'err.group.title', 'err.solo.body'],
    ['too-large', 'err.big.title', 'err.big.body'],
    ['unreadable-file', 'err.read.title', 'err.read.body'],
    ['unknown', 'err.read.title', 'err.read.body'],
  ] as const)('%s -> %s', (code, title, body) => {
    expect(describeProblem(fail(code))).toEqual({ title, body });
  });

  it('says an empty file is empty, with no further advice', () => {
    expect(describeProblem(fail('empty'))).toEqual({ title: 'err.empty.title' });
  });

  it('says how many people a group chat has', () => {
    expect(describeProblem(fail('group', 5))).toEqual({ title: 'err.group.title', body: 'err.group.body', params: { n: 5 } });
  });

  it('tells a storage problem apart from a reading problem', () => {
    expect(describeProblem(new SaveFailure(new Error('quota')))).toEqual({ title: 'err.save.title', body: 'err.save.body' });
  });

  it('treats anything unexpected as "could not be read"', () => {
    expect(describeProblem(new TypeError('boom'))).toEqual({ title: 'err.read.title', body: 'err.read.body' });
  });
});
