import type { CompactMessages } from '../engine/compact';
import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { ChatRecord, NarrativeRecord, ReplyRecord, StatsRecord } from './records';
import { STORES, type StoreName } from './schema';

/** A chat as it comes out of a copy of the data. No agreements: those are asked for again. */
export interface RestoredChat {
  chat: ChatRecord;
  messages: CompactMessages;
  raw?: string;
  numbers: StatsRecord;
  report?: NarrativeRecord;
  replies: readonly ReplyRecord[];
}

/**
 * Put back every chat of a copy, and the replies that belong to none, in one transaction: a copy
 * is back or it is not, and nothing of it can arrive after everything was deleted. Resolves with
 * the ids of the chats that came back; one that is already stored is left exactly as it is. Rejects,
 * with nothing stored, when it was cancelled before the end.
 */
export function restoreAll(c: Connection, entries: readonly RestoredChat[], loose: readonly ReplyRecord[], cancelled?: () => boolean): Promise<string[]> {
  const stores = [STORES.chats, STORES.messages, STORES.stats, STORES.narratives, STORES.replies];
  return c.run(stores, 'readwrite', async (tx) => {
    const there = async (store: StoreName, id: string) => (await requestToPromise<IDBValidKey | undefined>(tx.objectStore(store).getKey(id))) !== undefined;
    const back: string[] = [];
    const replies = [...loose];
    for (const entry of entries) {
      const { chat, messages, raw, numbers, report } = entry;
      if (await there(STORES.chats, chat.id)) continue;
      tx.objectStore(STORES.chats).put(chat);
      tx.objectStore(STORES.messages).put(raw === undefined ? { chatId: chat.id, messages } : { chatId: chat.id, messages, raw });
      tx.objectStore(STORES.stats).put(numbers);
      if (report) tx.objectStore(STORES.narratives).put(report);
      replies.push(...entry.replies);
      back.push(chat.id);
    }
    for (const reply of replies) if (!(await there(STORES.replies, reply.id))) tx.objectStore(STORES.replies).put(reply);
    // (Thrown inside the transaction: it undoes everything.)
    if (cancelled?.()) throw new Error('cancelled');
    return back;
  });
}
