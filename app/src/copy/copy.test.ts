// @vitest-environment node
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Message } from '../core';
import { pack } from '../engine/compact';
import { realCore } from '../engine/real-core';
import { answerWho } from '../flows/answerWho';
import { importAndStore } from '../flows/importChat';
import type { Services } from '../services';
import { createStorage } from '../storage';
import { chatRecord, narrativeRecord, replyRecord } from '../storage/fixtures.test-util';
import { ALL_STORES, DB_NAME } from '../storage/schema';
import { testServices, testEngine } from '../test/app';
import { atFromTs, looksLikeCopy, readCopy } from './format';
import { isCopyFile, restoreCopy } from './restore';
import { copyName, makeCopy } from './save';

const SAMPLE = readFileSync(new URL('../../../reference/examples/sample_chat.txt', import.meta.url), 'utf8');

function device(): Services & { factory: IDBFactory } {
  const factory = new IDBFactory();
  return { ...testServices({ storage: createStorage(factory), engine: testEngine(realCore) }), factory };
}

/** Every record of every store, as stored. */
async function everything(factory: IDBFactory): Promise<Record<string, unknown[]>> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = factory.open(DB_NAME);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const out: Record<string, unknown[]> = {};
  for (const name of ALL_STORES) {
    out[name] = await new Promise((resolve) => {
      const all = db.transaction(name).objectStore(name).getAll();
      all.onsuccess = () => resolve(all.result as unknown[]);
    });
  }
  db.close();
  return out;
}

/** Every number in a record except when it was counted, which is now. */
const counted = (records: unknown[]) => records.map((r) => ({ ...(r as object), computedAt: 0 }));

async function lived(): Promise<ReturnType<typeof device>> {
  const d = device();
  await d.storage.setSetting('ageConfirmed', { age: 18, at: 5 });
  await d.storage.setSetting('language', 'ja');
  const chat = await answerWho(d, (await importAndStore(d, { kind: 'text', name: 'sample.txt', text: SAMPLE }))!, 'Leo Brandt');
  await d.storage.setSetting('lastChatId', chat.id);
  const forChat = { chatId: chat.id, me: chat.me };
  await d.storage.saveNarrative(narrativeRecord(chat.id));
  await d.storage.saveConsent({ chatId: chat.id, agreedAt: 1, sendNames: false, request: '{"v":1}' });
  await d.storage.saveReplyConsent({ chatId: chat.id, agreedAt: 2, parts: ['style'] }, chat.me);
  const thumb = { text: 'wait yes. after 9 though', vibe: 'usual' as const, up: true, at: '2026-01-01T00:00:00.000Z' };
  await d.storage.saveReply(replyRecord('with-chat', { ...forChat, feedback: [thumb], copied: ['wait yes. after 9 though'], rejected: [{ index: 1, reason: 'style' }] }));
  await d.storage.saveReply(replyRecord('without-chat'));
  // One whose date order is still an open question: its text is part of what is kept.
  await importAndStore(d, { kind: 'text', name: 'open.txt', text: '[01/02/2024, 10:00:00] Ana: hi\n[01/02/2024, 10:01:00] Bo: hey "you" \\ 😂\n' });
  return d;
}

describe('a copy of my data', () => {
  it('brings everything back on an empty device, record for record', async () => {
    const from = await lived();
    const file = await makeCopy(from);
    const to = device();
    await to.storage.setSetting('ageConfirmed', { age: 18, at: 9 });
    const result = (await restoreCopy(to, file.blob))!;
    expect(result).toMatchObject({ back: 2, here: 0 });
    const [a, b] = [await everything(from.factory), await everything(to.factory)];
    expect(b.chats).toEqual(a.chats);
    expect(b.messages).toEqual(a.messages);
    expect(counted(b.stats!)).toEqual(counted(a.stats!));
    expect(b.narratives).toEqual(a.narratives);
    expect(b.replies).toEqual(a.replies);
    expect(result!.open).toBe((await from.storage.getSettings()).lastChatId);
    expect((await to.storage.getSettings()).language).toBe('ja');
  }, 30_000);

  it('holds the agreements, for the reader, and never puts them back', async () => {
    const from = await lived();
    const text = await (await makeCopy(from)).blob.text();
    const chats = (JSON.parse(text) as { chats: { agreements?: unknown }[] }).chats;
    expect(chats.filter((c) => c.agreements)).toHaveLength(1);
    const to = device();
    await restoreCopy(to, new Blob([text]));
    expect(await to.storage.listConsents()).toEqual([]);
    expect(await to.storage.listReplyConsents()).toEqual([]);
  }, 30_000);

  it('never answers the age question for anybody, whatever the file says', async () => {
    const text = await (await makeCopy(await lived())).blob.text();
    const file = JSON.parse(text) as { settings: Record<string, unknown> };
    // As a copy made under 17+ would have it, and as someone might write it in.
    file.settings = { ...file.settings, ageConfirmedAt: 5, ageConfirmed: { age: 99, at: 1 } };
    const to = device();
    await restoreCopy(to, new Blob([JSON.stringify(file)]));
    expect(await to.storage.listChats()).toHaveLength(2);
    expect(await to.storage.getSettings()).toEqual({ language: 'ja' });
  }, 30_000);

  it('is all or nothing: cancelled while it is read, or no room for the last chat, nothing of it is here', async () => {
    const file = await makeCopy(await lived());
    const to = device();
    expect(await restoreCopy(to, file.blob, { cancelled: () => true })).toBeNull();
    // The last thing that is written does not fit.
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, ...rest) {
      if (this.name === 'replies') throw new DOMException('full', 'QuotaExceededError');
      return real.call(this, value, ...rest);
    };
    try {
      await expect(restoreCopy(to, file.blob)).rejects.toMatchObject({ name: 'SaveFailure' });
    } finally {
      IDBObjectStore.prototype.put = real;
    }
    const left = await everything(to.factory);
    for (const name of ALL_STORES) expect(left[name], name).toEqual([]);
  }, 30_000);

  it('leaves what is already here alone, however often it is read', async () => {
    const from = await lived();
    const file = await makeCopy(from);
    const before = await everything(from.factory);
    expect(await restoreCopy(from, file.blob)).toEqual({ back: 0, here: 2, open: null });
    expect(await everything(from.factory)).toEqual(before);
  }, 30_000);

  it('can be read by a person: one message per line, with its time, writer and words', async () => {
    const d = device();
    await importAndStore(d, { kind: 'text', name: 'a.txt', text: '[13/01/2024, 10:00:00] Ana: hi\n[13/01/2024, 10:01:00] Bo: "hey"\n' });
    const text = await (await makeCopy(d)).blob.text();
    expect(text).toContain('\n        {"at":"2024-01-13T10:01:00","from":"Bo","kind":"text","text":"\\"hey\\""}\n');
    expect(text).toMatch(/^\{\n {2}"format": "rumu-copy",\n {2}"version": 1,\n/);
    expect(looksLikeCopy(text)).toBe(true);
    expect(await isCopyFile(new Blob([text]))).toBe(true);
    expect(await isCopyFile(new Blob(['{"messages": []}']))).toBe(false);
  });

  it('keeps every kind of message, milliseconds, odd names and odd text', async () => {
    const d = device();
    const at = (ts: number) => ({ ts, iso: new Date(ts).toISOString().slice(0, 19) });
    const odd: Message[] = [
      { ...at(1_700_000_000_123), sender: 'A"\\\u202e', text: '\ud83d', kind: 'text' },
      { ...at(1_700_000_001_000), sender: '😀', text: 'line\nbreak\u2028\t', kind: 'media' },
      { ...at(1_700_000_002_000), sender: '😀', text: '', kind: 'deleted' },
      { ...at(1_700_000_003_000), sender: 'A"\\\u202e', text: '3 min', kind: 'call' },
    ];
    await d.storage.saveChat(chatRecord('odd', { messageCount: 4, participants: [{ name: '😀', count: 2 }] }), pack(odd));
    const to = device();
    await restoreCopy(to, (await makeCopy(d)).blob);
    expect(await to.storage.getMessages('odd')).toEqual(await d.storage.getMessages('odd'));
    expect(atFromTs(1_700_000_000_123)).toBe('2023-11-14T22:13:20.123');
  });

  it('names the file by the day', () => {
    expect(copyName(new Date(2026, 11, 3))).toBe('rumu-copy-2026-12-03.json');
  });
});

describe('a file that is not a whole and sound copy changes nothing', () => {
  const good = async () => JSON.parse(await (await makeCopy(await lived())).blob.text()) as Record<string, unknown> & { chats: Record<string, unknown>[]; replies: Record<string, unknown>[] };

  it('is refused as a whole, with one code, before anything is stored', async () => {
    const base = await good();
    const edit = (change: (copy: typeof base) => void) => {
      const copy = structuredClone(base);
      change(copy);
      return JSON.stringify(copy);
    };
    const whole = JSON.stringify(base);
    const bad: Record<string, string> = {
      'cut short': whole.slice(0, whole.length / 2),
      'a newer version': edit((c) => void (c.version = 2)),
      'no chats': edit((c) => void delete (c as Partial<typeof base>).chats),
      'a message with no time': edit((c) => void ((c.chats[0]!.messages as { at?: unknown }[])[0]!.at = 'yesterday')),
      'a message of an unknown kind': edit((c) => void ((c.chats[0]!.messages as { kind?: unknown }[])[0]!.kind = 'virus')),
      'messages missing': edit((c) => void (c.chats[0]!.messages as unknown[]).pop()),
      'the same chat twice': edit((c) => void c.chats.push(c.chats[0]!)),
      'an id that is not one': edit((c) => void ((c.chats[0]!.chat as { id: unknown }).id = '../../x')),
      'a "you" who never wrote': edit((c) => void c.chats.forEach((x) => ((x.chat as { me: unknown }).me = 'Nobody'))),
      'a report of another shape': edit((c) => void c.chats.forEach((x) => ((x as Record<string, unknown>).report = { chatId: 'x', narrative: 'text' }))),
      'a reply whose request is not one': edit((c) => void (c.replies[0]!.request = { v: 1 })),
      'an option without a reason': edit((c) => void (c.replies[0]!.options = [{ text: 'hi' }])),
    };
    for (const [what, text] of Object.entries(bad)) {
      const to = device();
      await expect(restoreCopy(to, new Blob([text])), what).rejects.toMatchObject({ code: 'bad-copy' });
      expect(await to.storage.listChats(), what).toEqual([]);
      expect(await to.storage.listReplies(), what).toEqual([]);
    }
  }, 120_000);

  it('leaves behind fields it does not know, and numbers someone changed', async () => {
    const copy = await good();
    const chat = copy.chats.find((c) => (c.chat as { me: string | null }).me)! as unknown as { chat: Record<string, unknown>; numbers: { stats: { totals: { messages: number } } } };
    chat.chat.extra = '<script>';
    chat.numbers.stats.totals.messages = 1;
    const to = device();
    await restoreCopy(to, new Blob([JSON.stringify(copy)]));
    const id = chat.chat.id as string;
    expect(await to.storage.getChat(id)).not.toHaveProperty('extra');
    expect((await to.storage.getStats(id))!.stats.totals.messages).toBe(11_739);
  }, 30_000);

  it('readCopy never takes a prototype for a field', () => {
    expect(() => readCopy('{"format":"rumu-copy","version":1,"chats":[{"chat":{"__proto__":{"id":"x"}}}],"replies":[],"settings":{}}')).toThrow('chat.id');
  });
});
