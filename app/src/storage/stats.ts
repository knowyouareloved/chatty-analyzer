import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { StatsRecord } from './records';
import { STORES } from './schema';
import { STILL_STORES, stillThere } from './still';

/** Keep numbers that took a while to count, if the chat they were counted from is still stored and
 *  "you" is still the same person in it. They hold words and whole messages of the chat, so without it
 *  they would be what is left of something deleted. Rejects with ChatMissing. */
export function saveStatsForChat(c: Connection, record: StatsRecord): Promise<void> {
  return c.run([...STILL_STORES, STORES.stats], 'readwrite', async (tx) => {
    await stillThere(tx, { chatId: record.chatId, me: record.me });
    tx.objectStore(STORES.stats).put(record);
  });
}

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
