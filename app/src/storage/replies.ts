import type { ReplyFeedback } from '../core';
import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { ReplyConsentRecord, ReplyRecord } from './records';
import { STORES } from './schema';
import { STILL_STORES, stillThere } from './still';

/** Keep a set of replies, if what it was asked for is still there. Rejects with ChatMissing. */
export function saveReply(c: Connection, record: ReplyRecord): Promise<void> {
  return c.run([...STILL_STORES, STORES.replies], 'readwrite', async (tx) => {
    await stillThere(tx, record);
    tx.objectStore(STORES.replies).put(record);
  });
}

export function getReply(c: Connection, id: string): Promise<ReplyRecord | undefined> {
  return c.run(STORES.replies, 'readonly', (tx) => requestToPromise<ReplyRecord | undefined>(tx.objectStore(STORES.replies).get(id)));
}

const newestFirst = (a: ReplyRecord, b: ReplyRecord) => b.createdAt - a.createdAt;

/** Every kept set, newest first; with a chat id, only that chat's. */
export async function listReplies(c: Connection, chatId?: string): Promise<ReplyRecord[]> {
  const all = await c.run(STORES.replies, 'readonly', (tx) => {
    const store = tx.objectStore(STORES.replies);
    return requestToPromise<ReplyRecord[]>(chatId === undefined ? store.getAll() : store.index('chatId').getAll(chatId));
  });
  return all.sort(newestFirst);
}

export function deleteReply(c: Connection, id: string): Promise<void> {
  return c.run(STORES.replies, 'readwrite', (tx) => {
    tx.objectStore(STORES.replies).delete(id);
  });
}

/** Remember that a draft was copied. */
export function setReplyCopied(c: Connection, id: string, text: string): Promise<ReplyRecord | undefined> {
  return c.run(STORES.replies, 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.replies);
    const record = await requestToPromise<ReplyRecord | undefined>(store.get(id));
    if (!record) return undefined;
    const next: ReplyRecord = { ...record, copied: [...record.copied.filter((x) => x !== text), text] };
    store.put(next);
    return next;
  });
}

/** Set, change or (with null) take back the thumb on one reply of a kept set. */
export function setReplyFeedback(c: Connection, id: string, text: string, feedback: ReplyFeedback | null): Promise<ReplyRecord | undefined> {
  return c.run(STORES.replies, 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.replies);
    const record = await requestToPromise<ReplyRecord | undefined>(store.get(id));
    if (!record) return undefined;
    const next: ReplyRecord = { ...record, feedback: [...record.feedback.filter((f) => f.text !== text), ...(feedback ? [feedback] : [])] };
    store.put(next);
    return next;
  });
}

/** Remember "send without showing this first" for a chat that is still stored, and only while
 *  "you" is who it was when the parts were shown. */
export function saveReplyConsent(c: Connection, record: ReplyConsentRecord, me: string | null): Promise<void> {
  return c.run([...STILL_STORES, STORES.replyConsents], 'readwrite', async (tx) => {
    await stillThere(tx, { chatId: record.chatId, me });
    tx.objectStore(STORES.replyConsents).put(record);
  });
}

export function getReplyConsent(c: Connection, chatId: string): Promise<ReplyConsentRecord | undefined> {
  return c.run(STORES.replyConsents, 'readonly', (tx) =>
    requestToPromise<ReplyConsentRecord | undefined>(tx.objectStore(STORES.replyConsents).get(chatId)),
  );
}

export async function listReplyConsents(c: Connection): Promise<ReplyConsentRecord[]> {
  const all = await c.run(STORES.replyConsents, 'readonly', (tx) =>
    requestToPromise<ReplyConsentRecord[]>(tx.objectStore(STORES.replyConsents).getAll()),
  );
  return all.sort((a, b) => a.agreedAt - b.agreedAt);
}

export function deleteReplyConsent(c: Connection, chatId: string): Promise<void> {
  return c.run(STORES.replyConsents, 'readwrite', (tx) => {
    tx.objectStore(STORES.replyConsents).delete(chatId);
  });
}

/** Everything the reply helper kept for a chat goes: its sets, and the standing agreement.
 *  For when "you" turns out to be the other person: the style in them was theirs. */
export function forgetChatReplies(tx: IDBTransaction, chatId: string): Promise<void> {
  tx.objectStore(STORES.replyConsents).delete(chatId);
  const store = tx.objectStore(STORES.replies);
  return requestToPromise(store.index('chatId').getAllKeys(chatId)).then((keys) => {
    for (const key of keys) store.delete(key);
  });
}

export function deleteChatReplies(c: Connection, chatId: string): Promise<void> {
  return c.run([STORES.replies, STORES.replyConsents], 'readwrite', (tx) => forgetChatReplies(tx, chatId));
}

/** The whole history: every kept set of replies and every written report. Chats stay. */
export function clearHistory(c: Connection): Promise<void> {
  return c.run([STORES.replies, STORES.narratives], 'readwrite', (tx) => {
    tx.objectStore(STORES.replies).clear();
    tx.objectStore(STORES.narratives).clear();
  });
}

/** Forget every "sounds like me" and "not like me"; the drafts themselves stay. */
export function clearFeedback(c: Connection): Promise<void> {
  return c.run(STORES.replies, 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.replies);
    for (const record of await requestToPromise<ReplyRecord[]>(store.getAll())) {
      if (record.feedback.length > 0) store.put({ ...record, feedback: [] });
    }
  });
}
