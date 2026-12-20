import type { CompactMessages } from '../engine/compact';
import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { MessagesRecord } from './records';
import { STORES } from './schema';

/** The parsed messages of one chat, or undefined if the chat is not stored. */
export async function getMessages(c: Connection, chatId: string): Promise<CompactMessages | undefined> {
  const record = await c.run(STORES.messages, 'readonly', (tx) =>
    requestToPromise<MessagesRecord | undefined>(tx.objectStore(STORES.messages).get(chatId)),
  );
  return record?.messages;
}

/** The chat text kept for a chat whose date order is still undecided, if any. */
export async function getRawText(c: Connection, chatId: string): Promise<string | undefined> {
  const record = await c.run(STORES.messages, 'readonly', (tx) =>
    requestToPromise<MessagesRecord | undefined>(tx.objectStore(STORES.messages).get(chatId)),
  );
  return record?.raw;
}
