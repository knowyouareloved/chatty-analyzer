import { IDBFactory } from 'fake-indexeddb';
import { textsOf } from '../engine/compact';
import { describe, expect, it } from 'vitest';
import { chatRecord, compact, narrativeRecord, statsFixture } from './fixtures.test-util';
import { ChatMissing, createStorage, StorageUnavailable } from './index';

describe('storage facade', () => {
  it('walks the life of a chat: import, answer, compute, reopen, delete', async () => {
    const factory = new IDBFactory();
    const s = createStorage(factory);
    await s.saveChat(chatRecord('one'), compact());
    await s.updateChat('one', { me: 'Leo Brandt', meAnswered: true });
    await s.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    await s.setSetting('lastChatId', 'one');
    await s.close();

    // "Reload": a new facade over the same database sees everything.
    const again = createStorage(factory);
    expect((await again.listChats()).map((c) => c.id)).toEqual(['one']);
    expect((await again.getChat('one'))?.me).toBe('Leo Brandt');
    expect((await again.getStats('one'))?.stats.totals.messages).toBe(3);
    expect(textsOf((await again.getMessages('one'))!)).toEqual(['hiii', 'ya', 'pasta?']);
    expect((await again.getSettings()).lastChatId).toBe('one');

    await again.deleteEverything();
    expect(await again.listChats()).toEqual([]);
    expect(await again.getSettings()).toEqual({});
    await again.close();
  });

  it('tells this tab when another tab deleted everything (found in review: the other tab kept showing the chats)', async () => {
    const factory = new IDBFactory();
    let told = 0;
    const here = createStorage(factory, { onChangedElsewhere: () => told++ });
    const otherTab = createStorage(factory);
    await here.saveChat(chatRecord('one'), compact());
    expect(told).toBe(0);
    await otherTab.deleteEverything();
    expect(told).toBe(1);
    // It is about to reload. Work that was still going on in it (a long import, a copy read back)
    // puts nothing into the emptied database, and does not make a new one either.
    await expect(here.saveChat(chatRecord('two'), compact())).rejects.toBeInstanceOf(StorageUnavailable);
    await otherTab.close();
    expect((await factory.databases()).map((d) => d.name)).toEqual([]);
    // A tab's own delete-everything is not "elsewhere": it goes on from empty.
    const next = createStorage(factory, { onChangedElsewhere: () => told++ });
    await next.saveChat(chatRecord('two'), compact());
    await next.deleteEverything();
    await next.saveChat(chatRecord('three'), compact());
    expect(told).toBe(1);
    await next.close();
  });

  it('keeps no numbers without their chat: they hold its words', async () => {
    const s = createStorage(new IDBFactory());
    const numbers = (me: string | null) => ({ chatId: 'one', me, stats: statsFixture(), flags: [], computedAt: 1 });
    await s.saveChat(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }), compact());
    // Counted before "which one is you" was changed.
    await expect(s.saveStats(numbers('Maya Ortiz'))).rejects.toBeInstanceOf(ChatMissing);
    await s.saveStats(numbers('Leo Brandt'));
    await s.deleteChat('one');
    await expect(s.saveStats(numbers('Leo Brandt'))).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.getStats('one')).toBeUndefined();
    await s.close();
  });

  it('answers false, not an error, when the browser cannot promise persistence', async () => {
    const s = createStorage(new IDBFactory());
    await expect(s.requestPersistence()).resolves.toBe(false);
    await s.close();
  });

  it('keeps an agreement or a report only with its chat: a late answer cannot bring back what was deleted', async () => {
    const s = createStorage(new IDBFactory());
    await s.saveChat(chatRecord('one'), compact());
    await s.saveChat(chatRecord('two'), compact());
    const consent = (chatId: string) => ({ chatId, agreedAt: 1, sendNames: false, request: '{}' });
    await s.saveConsent(consent('one'));
    await s.saveNarrative(narrativeRecord('one'));
    expect(await s.getNarrative('one')).toBeDefined();

    await s.deleteChat('one');
    await expect(s.saveNarrative(narrativeRecord('one'))).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveConsent(consent('one'))).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.getNarrative('one')).toBeUndefined();
    expect(await s.getConsent('one')).toBeUndefined();

    await s.deleteEverything();
    await expect(s.saveNarrative(narrativeRecord('two'))).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveConsent(consent('two'))).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.listConsents()).toEqual([]);
    expect(await s.getNarrative('two')).toBeUndefined();
    await s.close();
  });
});
