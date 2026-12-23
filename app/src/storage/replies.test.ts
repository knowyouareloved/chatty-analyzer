import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { chatRecord, compact, narrativeRecord, replyRecord } from './fixtures.test-util';
import { ChatMissing, createStorage } from './index';

async function ready() {
  const s = createStorage(new IDBFactory());
  await s.setSetting('ageConfirmed', { age: 18, at: 1 });
  await s.saveChat(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }), compact());
  await s.saveChat(chatRecord('two', { me: 'Leo Brandt', meAnswered: true }), compact());
  return s;
}
const forOne = { chatId: 'one', me: 'Leo Brandt' };

describe('kept replies', () => {
  it('reads back what was sent, shown and withheld, newest first, per chat or all', async () => {
    const s = await ready();
    const a = replyRecord('a', { ...forOne, createdAt: 1, rejected: [{ index: 2, reason: 'invented' }] });
    await s.saveReply(a);
    await s.saveReply(replyRecord('b', { ...forOne, createdAt: 3 }));
    await s.saveReply(replyRecord('c', { createdAt: 2 }));
    expect(await s.getReply('a')).toEqual(a);
    expect((await s.listReplies()).map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect((await s.listReplies('one')).map((r) => r.id)).toEqual(['b', 'a']);
    expect(await s.listReplies('two')).toEqual([]);
    await s.deleteReply('b');
    expect((await s.listReplies()).map((r) => r.id)).toEqual(['c', 'a']);
    await s.close();
  });

  it('keeps one thumb per reply text; it can be changed and taken back', async () => {
    const s = await ready();
    const record = replyRecord('a');
    await s.saveReply(record);
    const text = record.options[0]!.text;
    const thumb = (up: boolean, at: string) => ({ text, vibe: 'usual' as const, up, at });
    await s.setReplyFeedback('a', text, thumb(true, '2026-01-01T00:00:00Z'));
    await s.setReplyFeedback('a', text, thumb(false, '2026-01-02T00:00:00Z'));
    expect((await s.getReply('a'))!.feedback).toEqual([thumb(false, '2026-01-02T00:00:00Z')]);
    await s.setReplyFeedback('a', text, null);
    expect((await s.getReply('a'))!.feedback).toEqual([]);
    expect(await s.setReplyFeedback('gone', text, thumb(true, 'x'))).toBeUndefined();
    await s.close();
  });
});

describe('an answer that arrives late writes nothing', () => {
  it('when its chat was deleted', async () => {
    const s = await ready();
    await s.deleteChat('one');
    await expect(s.saveReply(replyRecord('a', forOne))).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveReplyConsent({ chatId: 'one', agreedAt: 1, parts: [] }, 'Leo Brandt')).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.listReplies()).toEqual([]);
    expect(await s.listReplyConsents()).toEqual([]);
    await s.close();
  });

  it('when "you" became the other person meanwhile, in this tab or another: replies, agreements and reports alike', async () => {
    const s = await ready();
    await s.updateChat('one', { me: 'Maya Ortiz' });
    await expect(s.saveReply(replyRecord('a', forOne))).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveReplyConsent({ chatId: 'one', agreedAt: 1, parts: [] }, 'Leo Brandt')).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveNarrative(narrativeRecord('one'), 'Leo Brandt')).rejects.toBeInstanceOf(ChatMissing);
    await expect(s.saveConsent({ chatId: 'one', agreedAt: 1, sendNames: false, request: '{}' }, 'Leo Brandt')).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.getNarrative('one')).toBeUndefined();
    await s.saveNarrative(narrativeRecord('one'), 'Maya Ortiz');
    await s.close();
  });

  it('when everything was deleted, even for a message that belongs to no chat', async () => {
    const s = await ready();
    await s.saveReply(replyRecord('before'));
    await s.deleteEverything();
    await expect(s.saveReply(replyRecord('after'))).rejects.toBeInstanceOf(ChatMissing);
    expect(await s.listReplies()).toEqual([]);
    await s.close();
  });
});

describe('the standing agreement', () => {
  it('is one per chat, holds the kinds of part agreed to, and can be taken back', async () => {
    const s = await ready();
    await s.saveReplyConsent({ chatId: 'one', agreedAt: 5, parts: ['style', 'moments'] }, 'Leo Brandt');
    await s.saveReplyConsent({ chatId: 'one', agreedAt: 6, parts: ['style'] }, 'Leo Brandt');
    await s.saveReplyConsent({ chatId: 'two', agreedAt: 2, parts: [] }, 'Leo Brandt');
    expect(await s.getReplyConsent('one')).toEqual({ chatId: 'one', agreedAt: 6, parts: ['style'] });
    expect((await s.listReplyConsents()).map((r) => r.chatId)).toEqual(['two', 'one']);
    await s.deleteReplyConsent('one');
    expect(await s.getReplyConsent('one')).toBeUndefined();
    await s.close();
  });
});
