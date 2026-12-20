import type { CompactMessages } from '../engine/compact';
import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { ChatRecord, MessagesRecord } from './records';
import { STORES } from './schema';

/**
 * Save a chat and its messages together: either both are stored or neither is. `raw` is the
 * chat text, passed only while the date order is undecided; saving without it removes it.
 */
export function saveChat(c: Connection, chat: ChatRecord, messages: CompactMessages, raw?: string): Promise<void> {
  return c.run([STORES.chats, STORES.messages], 'readwrite', (tx) => {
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
