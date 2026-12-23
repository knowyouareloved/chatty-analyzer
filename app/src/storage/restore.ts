import type { CompactMessages } from '../engine/compact';
import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { ChatRecord, NarrativeRecord, ReplyRecord, StatsRecord } from './records';
import { STORES } from './schema';

/** A chat as it comes out of a copy of the data. No agreements: those are asked for again. */
export interface RestoredChat {
  chat: ChatRecord;
  messages: CompactMessages;
  raw?: string;
  numbers: StatsRecord;
  report?: NarrativeRecord;
  replies: readonly ReplyRecord[];
}

export function restoreChat(c: Connection, entry: RestoredChat): Promise<boolean> {
  const stores = [STORES.chats, STORES.messages, STORES.stats, STORES.narratives, STORES.replies];
  return c.run(stores, 'readwrite', async (tx) => {
    const { chat, messages, raw, numbers, report, replies } = entry;
    const there = await requestToPromise<IDBValidKey | undefined>(tx.objectStore(STORES.chats).getKey(chat.id));
    if (there !== undefined) return false;
    tx.objectStore(STORES.chats).put(chat);
    tx.objectStore(STORES.messages).put(raw === undefined ? { chatId: chat.id, messages } : { chatId: chat.id, messages, raw });
    tx.objectStore(STORES.stats).put(numbers);
    if (report) tx.objectStore(STORES.narratives).put(report);
    for (const reply of replies) tx.objectStore(STORES.replies).put(reply);
    return true;
  });
}

export function restoreReplies(c: Connection, records: readonly ReplyRecord[]): Promise<number> {
  return c.run(STORES.replies, 'readwrite', async (tx) => {
    const store = tx.objectStore(STORES.replies);
    let added = 0;
    for (const record of records) {
      if ((await requestToPromise<IDBValidKey | undefined>(store.getKey(record.id))) !== undefined) continue;
      store.put(record);
      added++;
    }
    return added;
  });
}
