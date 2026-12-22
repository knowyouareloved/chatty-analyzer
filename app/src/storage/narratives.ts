import { ChatMissing, type Connection } from './connection';
import { requestToPromise } from './idb';
import type { NarrativeRecord } from './records';
import { STORES } from './schema';

/** Keep the checked report with its chat; writing again replaces the earlier one. */
export function saveNarrative(c: Connection, record: NarrativeRecord): Promise<void> {
  return c.run(STORES.narratives, 'readwrite', (tx) => {
    tx.objectStore(STORES.narratives).put(record);
  });
}

export function getNarrative(c: Connection, chatId: string): Promise<NarrativeRecord | undefined> {
  return c.run(STORES.narratives, 'readonly', (tx) =>
    requestToPromise<NarrativeRecord | undefined>(tx.objectStore(STORES.narratives).get(chatId)),
  );
}

export function deleteNarrative(c: Connection, chatId: string): Promise<void> {
  return c.run(STORES.narratives, 'readwrite', (tx) => {
    tx.objectStore(STORES.narratives).delete(chatId);
  });
}

/**
 * Keep a report only if its chat is still stored, decided in the same transaction. A report
 * arrives long after it was asked for; if the chat (or everything) was deleted in between,
 * the answer must not put the chat's messages back on the device. Rejects with ChatMissing.
 */
export function saveNarrativeForChat(c: Connection, record: NarrativeRecord): Promise<void> {
  return c.run([STORES.chats, STORES.narratives], 'readwrite', async (tx) => {
    const chat = await requestToPromise<unknown>(tx.objectStore(STORES.chats).get(record.chatId));
    if (chat === undefined) throw new ChatMissing();
    tx.objectStore(STORES.narratives).put(record);
  });
}
