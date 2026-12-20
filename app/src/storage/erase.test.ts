import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { getChat, listChats, saveChat } from './chats';
import { Connection } from './connection';
import { deleteChat, deleteEverything } from './erase';
import { chatRecord, compact, statsFixture } from './fixtures.test-util';
import { getMessages } from './messages';
import { DB_NAME } from './schema';
import { getSettings, setSetting } from './settings';
import { getStats, saveStats } from './stats';

async function seeded() {
  const factory = new IDBFactory();
  const c = new Connection(factory);
  for (const id of ['one', 'two']) {
    await saveChat(c, chatRecord(id), compact());
    await saveStats(c, { chatId: id, me: null, stats: statsFixture(), flags: [], computedAt: 1 });
  }
  await setSetting(c, 'language', 'es');
  await setSetting(c, 'ageConfirmedAt', 42);
  await setSetting(c, 'lastChatId', 'one');
  return { factory, c };
}

describe('deleting one chat', () => {
  it('removes its summary, messages and stats and nothing else', async () => {
    const { c } = await seeded();
    await deleteChat(c, 'one');
    expect(await getChat(c, 'one')).toBeUndefined();
    expect(await getMessages(c, 'one')).toBeUndefined();
    expect(await getStats(c, 'one')).toBeUndefined();
    expect((await listChats(c)).map((x) => x.id)).toEqual(['two']);
    expect(await getMessages(c, 'two')).toBeDefined();
    expect(await getStats(c, 'two')).toBeDefined();
    await c.close();
  });

  it('forgets "last opened" only when it pointed at the deleted chat', async () => {
    const { c } = await seeded();
    await deleteChat(c, 'two');
    expect((await getSettings(c)).lastChatId).toBe('one');
    await deleteChat(c, 'one');
    expect((await getSettings(c)).lastChatId).toBeUndefined();
    expect((await getSettings(c)).language).toBe('es');
    await c.close();
  });

  it('is a no-op for a chat that does not exist', async () => {
    const { c } = await seeded();
    await deleteChat(c, 'ghost');
    expect(await listChats(c)).toHaveLength(2);
    await c.close();
  });
});

describe('deleting everything', () => {
  it('leaves no chat, message, stat or setting behind', async () => {
    const { c } = await seeded();
    const result = await deleteEverything(c);
    expect(result).toEqual({ cleared: true, databaseRemoved: true });
    expect(await listChats(c)).toEqual([]);
    expect(await getMessages(c, 'one')).toBeUndefined();
    expect(await getStats(c, 'two')).toBeUndefined();
    expect(await getSettings(c)).toEqual({});
    await c.close();
  });

  it('removes the database itself, not just its rows', async () => {
    const { factory, c } = await seeded();
    await deleteEverything(c);
    expect((await factory.databases()).map((d) => d.name)).not.toContain(DB_NAME);
  });

  it('still empties every store when another tab keeps the database open', async () => {
    const { factory, c } = await seeded();
    // A second connection that ignores the request to close, like a stuck background tab.
    const stubborn = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = factory.open(DB_NAME);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const result = await deleteEverything(c);
    expect(result.cleared).toBe(true);
    stubborn.close();
    expect(await listChats(c)).toEqual([]);
    expect(await getSettings(c)).toEqual({});
    await c.close();
  });

  it('can be used again straight away', async () => {
    const { c } = await seeded();
    await deleteEverything(c);
    await saveChat(c, chatRecord('fresh'), compact());
    expect((await listChats(c)).map((x) => x.id)).toEqual(['fresh']);
    await c.close();
  });
});
