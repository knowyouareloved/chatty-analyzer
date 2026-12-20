import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { StatsRecord } from './records';
import { STORES } from './schema';

export function saveStats(c: Connection, record: StatsRecord): Promise<void> {
  return c.run(STORES.stats, 'readwrite', (tx) => {
    tx.objectStore(STORES.stats).put(record);
  });
}

export function getStats(c: Connection, chatId: string): Promise<StatsRecord | undefined> {
  return c.run(STORES.stats, 'readonly', (tx) =>
    requestToPromise<StatsRecord | undefined>(tx.objectStore(STORES.stats).get(chatId)),
  );
}
