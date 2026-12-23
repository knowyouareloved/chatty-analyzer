import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import { testEngine, testServices } from '../test/app';
import { chatRecord, compact, narrativeRecord, replyRecord } from '../storage/fixtures.test-util';
import { createStorage } from '../storage';
import { answerWho, ChatGone } from './answerWho';
import { importAndStore } from './importChat';

const text = { kind: 'text' as const, name: 'pasted.txt', text: CHAT_TEXT };

/** A core that cannot decide the date order and shifts every message when told "mdy". */
function undecidedCore() {
  const parse = vi.fn((t: string, o?: { dateOrder?: 'dmy' | 'mdy' }) => {
    const base = standInCore.parseChat(t);
    const shift = (iso: string) => new Date(Date.parse(iso + "Z") + 86_400_000).toISOString().slice(0, 19);
    const messages = o?.dateOrder === "mdy" ? base.messages.map((m) => ({ ...m, ts: m.ts + 86_400_000, iso: shift(m.iso) })) : base.messages;
    return { ...base, messages, dateOrder: o?.dateOrder ?? ('dmy' as const), dateOrderDecided: o?.dateOrder !== undefined };
  });
  return { core: { ...standInCore, parseChat: parse }, parse };
}

describe('answerWho', () => {
  it('records the answer and recounts with "me" second', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    const next = await answerWho(services, chat, 'Maya Ortiz');
    expect(next).toMatchObject({ me: 'Maya Ortiz', meAnswered: true });
    expect(await services.storage.getChat(chat.id)).toEqual(next);
    const stats = (await services.storage.getStats(chat.id))!;
    expect(stats.me).toBe('Maya Ortiz');
    expect(stats.stats.people).toEqual({ A: 'Leo Brandt', B: 'Maya Ortiz' });
  });

  it('keeps the messages untouched when the date order was never in doubt', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    const before = await services.storage.getMessages(chat.id);
    await answerWho(services, chat, 'Leo Brandt');
    expect(await services.storage.getMessages(chat.id)).toEqual(before);
  });

  it('does not bring back a chat that another tab deleted while it was being counted', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    const analyze = services.engine.analyze;
    services.engine.analyze = async (...args) => {
      const counted = await analyze(...args);
      await services.storage.deleteChat(chat.id);
      return counted;
    };
    await expect(answerWho(services, chat, 'Leo Brandt')).rejects.toBeInstanceOf(ChatGone);
    expect([await services.storage.listChats(), await services.storage.getMessages(chat.id), await services.storage.getStats(chat.id)]).toEqual([[], undefined, undefined]);
  });

  it('does not write over a newer export that another tab added meanwhile', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    const grown = { ...chat, messageCount: 99, importedAt: chat.importedAt + 5, lastIso: '2030-01-01T00:00:00' };
    const analyze = services.engine.analyze;
    services.engine.analyze = async (...args) => {
      const counted = await analyze(...args);
      await services.storage.saveChat(grown, compact());
      return counted;
    };
    await expect(answerWho(services, chat, 'Leo Brandt')).rejects.toBeInstanceOf(ChatGone);
    expect(await services.storage.getChat(chat.id)).toEqual(grown);
  });

  it('tells the other tabs, whose numbers say "you" about the wrong person now', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    const heard: unknown[] = [];
    services.storage = createStorage(new IDBFactory(), { channel: { postMessage: (m: unknown) => void heard.push(m), addEventListener: () => undefined } as never });
    await services.storage.saveChat(chat, compact());
    heard.length = 0;
    await answerWho(services, chat, 'Leo Brandt');
    expect(heard).toContainEqual(expect.objectContaining({ chatId: chat.id, what: 'changed' }));
  });

  it('reads the chat again when the user corrects the date order, then forgets the text', async () => {
    const { core, parse } = undecidedCore();
    const services = testServices({ engine: testEngine(core) });
    const chat = (await importAndStore(services, text))!;
    expect(await services.storage.getRawText(chat.id)).toBe(CHAT_TEXT);
    const next = await answerWho(services, chat, 'Leo Brandt', 'mdy');
    expect(parse).toHaveBeenLastCalledWith(CHAT_TEXT, { dateOrder: 'mdy' });
    expect(next).toMatchObject({ dateOrder: 'mdy', dateOrderDecided: true, firstIso: '2025-01-11T11:11:00' });
    expect(await services.storage.getRawText(chat.id)).toBeUndefined();
    expect((await services.storage.getStats(chat.id))!.stats.range[0]).toBe('2025-01-11T11:11:00');
  });

  it('does not read again when the user confirms the parser\'s guess, but still settles it', async () => {
    const { core, parse } = undecidedCore();
    const services = testServices({ engine: testEngine(core) });
    const chat = (await importAndStore(services, text))!;
    parse.mockClear();
    const next = await answerWho(services, chat, 'Leo Brandt', 'dmy');
    expect(parse).not.toHaveBeenCalled();
    expect(next).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: true });
    expect(await services.storage.getRawText(chat.id)).toBeUndefined();
  });

  it('fails clearly when the chat was deleted meanwhile, and stores nothing', async () => {
    const services = testServices();
    const chat = (await importAndStore(services, text))!;
    await services.storage.deleteChat(chat.id);
    await expect(answerWho(services, chat, 'Leo Brandt')).rejects.toBeInstanceOf(ChatGone);
    expect(await services.storage.listChats()).toEqual([]);
  });

  it('removes a written report that was made for a different "you", and keeps one that still fits', async () => {
    const services = testServices();
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    await services.storage.saveNarrative(narrativeRecord('one'));
    await answerWho(services, chat, 'Leo Brandt');
    expect(await services.storage.getNarrative('one')).toBeDefined();
    await answerWho(services, chat, 'Maya Ortiz');
    expect(await services.storage.getNarrative('one')).toBeUndefined();
  });

  it('drops the replies and the standing agreement when "you" changes, and keeps them when it does not', async () => {
    const services = testServices();
    const imported = (await importAndStore(services, text))!;
    let chat = await answerWho(services, imported, 'Maya Ortiz');
    const keep = async () => {
      await services.storage.saveReply(replyRecord('r', { chatId: chat.id, me: chat.me }));
      await services.storage.saveReplyConsent({ chatId: chat.id, agreedAt: 1, parts: ['style'] }, chat.me);
    };
    await keep();
    chat = await answerWho(services, chat, 'Maya Ortiz');
    expect(await services.storage.listReplies(chat.id)).toHaveLength(1);
    chat = await answerWho(services, chat, 'Leo Brandt');
    expect(await services.storage.listReplies(chat.id)).toEqual([]);
    expect(await services.storage.getReplyConsent(chat.id)).toBeUndefined();
  });
});
