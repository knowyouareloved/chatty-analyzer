import type { CompactMessages } from '../engine/compact';
import { ChatMissing, type Connection } from './connection';
import { requestToPromise } from './idb';
import type { ChatRecord, MessagesRecord, StatsRecord } from './records';
import { forgetChatReplies } from './replies';
import { STORES } from './schema';

/**
 * Save a chat, its messages and its first numbers together: all are stored or none is. `raw` is the
 * chat text, passed only while the date order is undecided; saving without it removes it.
 */
export function saveChat(c: Connection, chat: ChatRecord, messages: CompactMessages, raw?: string, numbers?: StatsRecord): Promise<void> {
  return c.run([STORES.chats, STORES.messages, STORES.stats], 'readwrite', (tx) => {
    if (numbers) tx.objectStore(STORES.stats).put(numbers);
    tx.objectStore(STORES.chats).put(chat);
    const record: MessagesRecord = raw === undefined ? { chatId: chat.id, messages } : { chatId: chat.id, messages, raw };
    tx.objectStore(STORES.messages).put(record);
  });
}

export function getChat(c: Connection, id: string): Promise<ChatRecord | undefined> {
  return c.run(STORES.chats, 'readonly', (tx) =>
    requestToPromise<ChatRecord | undefined>(tx.objectStore(STORES.chats).get(id)),
  );
}

/** Every stored chat, newest import first. */
export async function listChats(c: Connection): Promise<ChatRecord[]> {
  const all = await c.run(STORES.chats, 'readonly', (tx) =>
    requestToPromise<ChatRecord[]>(tx.objectStore(STORES.chats).index('importedAt').getAll()),
  );
  return all.reverse();
}

/** Change fields of a stored chat (for example who "me" is). Resolves with the new record,
 *  or undefined if the chat no longer exists. */
export function updateChat(
  c: Connection,
  id: string,
  patch: Partial<Omit<ChatRecord, 'id'>>,
): Promise<ChatRecord | undefined> {
  return c.run(STORES.chats, 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.chats);
    const current = await requestToPromise<ChatRecord | undefined>(store.get(id));
    if (!current) return undefined;
    const next: ChatRecord = { ...current, ...patch, id };
    store.put(next);
    return next;
  });
}

/** What a newer export, or an answer to "which one is you", makes of a stored chat. */
export interface ChatUpdate {
  chat: ChatRecord;
  /** Left out when they stay as they are. */
  messages?: CompactMessages;
  numbers: StatsRecord;
}

/**
 * Put a chat that was merged with a newer export in the place of the stored one: record,
 * messages and numbers together, or nothing. `from` is the chat as it was read before merging.
 * Merging takes time, and meanwhile the stored chat can have been deleted, turned around or
 * updated in another tab. Then this rejects with ChatMissing and what is stored stays: putting
 * the older half of the work on top would drop messages.
 *
 * What was made from the chat stays, unless "you" is the other person now. A report then calls the
 * wrong one "you", drafts were written in the wrong voice, and the standing agreement was given for
 * the other person's style. They go in the same transaction, so that no agreement is ever there for
 * somebody who did not give it.
 */
export function replaceChat(c: Connection, from: ChatRecord, { chat, messages, numbers }: ChatUpdate): Promise<void> {
  return c.run([STORES.chats, STORES.messages, STORES.stats, STORES.narratives, STORES.replies, STORES.replyConsents], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.chats);
    const now = await requestToPromise<ChatRecord | undefined>(store.get(from.id));
    if (!now || now.me !== from.me || now.messageCount !== from.messageCount || now.importedAt !== from.importedAt) throw new ChatMissing();
    store.put({ ...chat, id: from.id });
    if (messages) {
      const record: MessagesRecord = { chatId: from.id, messages };
      tx.objectStore(STORES.messages).put(record);
    }
    tx.objectStore(STORES.stats).put({ ...numbers, chatId: from.id });
    if (chat.me !== from.me) {
      tx.objectStore(STORES.narratives).delete(from.id);
      await forgetChatReplies(tx, from.id);
    }
  });
}
