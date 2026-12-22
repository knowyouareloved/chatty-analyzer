import type { Connection } from './connection';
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
