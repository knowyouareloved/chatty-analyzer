import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { unpack } from '../engine/compact';
import { getChat, listChats, saveChat, updateChat } from './chats';
import { Connection } from './connection';
import { chatRecord, compact, sampleMessages } from './fixtures.test-util';
import { getMessages, getRawText } from './messages';

const fresh = () => new Connection(new IDBFactory());

describe('stored chats', () => {
  it('saves a chat with its messages and reads both back', async () => {
    const c = fresh();
    await saveChat(c, chatRecord('one'), compact());
    expect(await getChat(c, 'one')).toEqual(chatRecord('one'));
    const stored = await getMessages(c, 'one');
    expect(stored && unpack(stored)).toEqual(sampleMessages);
    await c.close();
  });

  it('keeps typed arrays as typed arrays across storage', async () => {
    const c = fresh();
    await saveChat(c, chatRecord('one'), compact());
    const stored = await getMessages(c, 'one');
    // Compared by tag, not instanceof: the clone comes back from another realm under jsdom.
    const tag = (v: unknown) => Object.prototype.toString.call(v);
    expect(tag(stored?.ts)).toBe('[object Float64Array]');
    expect(tag(stored?.sender)).toBe('[object Uint16Array]');
    expect(tag(stored?.kind)).toBe('[object Uint8Array]');
    await c.close();
  });

  it('keeps the chat text only while asked to, and drops it on the next save', async () => {
    const c = fresh();
    await saveChat(c, chatRecord('one', { dateOrderDecided: false }), compact(), '1/2/25, 10:00 - Maya: hi');
    expect(await getRawText(c, 'one')).toBe('1/2/25, 10:00 - Maya: hi');
    await saveChat(c, chatRecord('one', { dateOrderDecided: true }), compact());
    expect(await getRawText(c, 'one')).toBeUndefined();
    expect(await getMessages(c, 'one')).toBeDefined();
    await c.close();
  });

  it('returns undefined for a chat that is not stored', async () => {
    const c = fresh();
    expect(await getChat(c, 'nope')).toBeUndefined();
    expect(await getMessages(c, 'nope')).toBeUndefined();
    await c.close();
  });

  it('lists chats newest import first', async () => {
    const c = fresh();
    await saveChat(c, chatRecord('old', { importedAt: 1 }), compact());
    await saveChat(c, chatRecord('new', { importedAt: 3 }), compact());
    await saveChat(c, chatRecord('mid', { importedAt: 2 }), compact());
    expect((await listChats(c)).map((x) => x.id)).toEqual(['new', 'mid', 'old']);
    await c.close();
  });

  it('updates fields of a chat without touching the rest', async () => {
    const c = fresh();
    await saveChat(c, chatRecord('one'), compact());
    const next = await updateChat(c, 'one', { me: 'Leo Brandt', meAnswered: true });
    expect(next).toEqual(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }));
    expect(await getChat(c, 'one')).toEqual(next);
    await c.close();
  });

  it('does not create a chat when updating one that is gone', async () => {
    const c = fresh();
    expect(await updateChat(c, 'ghost', { me: 'x' })).toBeUndefined();
    expect(await listChats(c)).toEqual([]);
    await c.close();
  });
});
