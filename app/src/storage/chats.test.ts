import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../engine/compact';
import { getChat, listChats, replaceChat, saveChat, updateChat, type ChatUpdate } from './chats';
import { ChatMissing, Connection } from './connection';
import { chatRecord, compact, narrativeRecord, replyRecord, sampleMessages, statsFixture } from './fixtures.test-util';
import { getMessages, getRawText } from './messages';
import { getNarrative, saveNarrativeForChat } from './narratives';
import { getReplyConsent, listReplies, saveReply, saveReplyConsent } from './replies';
import { getStats, saveStats } from './stats';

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

describe('a chat put together with a newer export', () => {
  const more = pack([...sampleMessages, { ...sampleMessages[2]!, text: 'or pizza' }]);
  const before = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
  const update: ChatUpdate = {
    chat: { ...before, messageCount: 4, importedAt: before.importedAt + 1 },
    messages: more,
    numbers: { chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 2 },
  };

  async function withOne() {
    const c = fresh();
    await saveChat(c, before, compact());
    await saveStats(c, { chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    return c;
  }

  it('changes the record, the messages and the numbers together, and leaves the report', async () => {
    const c = await withOne();
    await saveNarrativeForChat(c, narrativeRecord('one'));
    await replaceChat(c, before, update);
    expect(await getChat(c, 'one')).toEqual(update.chat);
    expect(unpack((await getMessages(c, 'one'))!)).toHaveLength(4);
    expect((await getStats(c, 'one'))!.computedAt).toBe(2);
    expect(await getNarrative(c, 'one')).toBeDefined();
    await c.close();
  });

  it('takes what rested on another "you" along, the standing agreement first of all', async () => {
    const c = await withOne();
    await saveNarrativeForChat(c, narrativeRecord('one'));
    await saveReply(c, replyRecord('r', { chatId: 'one', me: 'Leo Brandt' }));
    await saveReplyConsent(c, { chatId: 'one', agreedAt: 1, parts: ['style'] }, 'Leo Brandt');
    await replaceChat(c, before, { chat: { ...before, me: 'Maya Ortiz' }, numbers: { ...update.numbers, me: 'Maya Ortiz' } });
    expect(await getReplyConsent(c, 'one')).toBeUndefined();
    expect(await listReplies(c)).toEqual([]);
    expect(await getNarrative(c, 'one')).toBeUndefined();
    await c.close();
  });

  it('writes nothing when the stored chat is not the one it was merged from', async () => {
    for (const change of [{ me: 'Maya Ortiz' }, { messageCount: 5 }, { importedAt: 9 }]) {
      const c = await withOne();
      await updateChat(c, 'one', change);
      await expect(replaceChat(c, before, update)).rejects.toBeInstanceOf(ChatMissing);
      expect(await getChat(c, 'one')).toEqual({ ...before, ...change });
      expect(unpack((await getMessages(c, 'one'))!)).toHaveLength(3);
      expect((await getStats(c, 'one'))!.computedAt).toBe(1);
      await c.close();
    }
  });

  it('does not bring a deleted chat back', async () => {
    const c = fresh();
    await expect(replaceChat(c, before, update)).rejects.toBeInstanceOf(ChatMissing);
    expect(await listChats(c)).toEqual([]);
    expect(await getMessages(c, 'one')).toBeUndefined();
    await c.close();
  });
});
