import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { NarrativeRecord } from './records';
import { STORES } from './schema';
import { STILL_STORES, stillThere } from './still';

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
 * Keep a report only if its chat is still stored, and "you" is still who they were when it was
 * asked for (see stillThere). Rejects with ChatMissing.
 */
export function saveNarrativeForChat(c: Connection, record: NarrativeRecord, me?: string | null): Promise<void> {
  return c.run([...STILL_STORES, STORES.narratives], 'readwrite', async (tx) => {
    await stillThere(tx, { chatId: record.chatId, me });
    tx.objectStore(STORES.narratives).put(record);
  });
}

export function listNarratives(c: Connection): Promise<NarrativeRecord[]> {
  return c.run(STORES.narratives, 'readonly', (tx) => requestToPromise<NarrativeRecord[]>(tx.objectStore(STORES.narratives).getAll()));
}
