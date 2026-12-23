import { ChatMissing } from './connection';
import { requestToPromise } from './idb';
import type { ChatRecord, SettingRecord } from './records';
import { STORES, type StoreName } from './schema';

/** What work that takes time was started for. `chatId: null` is work for no stored chat. */
export interface For {
  chatId: string | null;
  /** Who "you" were when it started; leave it out where the answer does not matter. */
  me?: string | null;
}

/** The stores `stillThere` reads: name them in the transaction that calls it. */
export const STILL_STORES: readonly StoreName[] = [STORES.chats, STORES.settings];

/**
 * Is what this was made for still on the device? Called INSIDE the transaction that writes, so
 * nothing can be deleted between the question and the write. An answer from the network
 * arrives long after it was asked for; meanwhile, here or in another tab, the user may have
 *   - deleted the chat, or everything (the age confirmation goes with everything, so its
 *     absence says so even for work that belongs to no chat), or
 *   - said that they are the other person, which turns every "you" in the answer around.
 * Throws ChatMissing, and then nothing is written.
 */
export async function stillThere(tx: IDBTransaction, { chatId, me }: For): Promise<void> {
  if (chatId === null) {
    const age = await requestToPromise<SettingRecord | undefined>(tx.objectStore(STORES.settings).get('ageConfirmedAt'));
    if (age === undefined) throw new ChatMissing();
    return;
  }
  const chat = await requestToPromise<ChatRecord | undefined>(tx.objectStore(STORES.chats).get(chatId));
  if (chat === undefined || (me !== undefined && chat.me !== me)) throw new ChatMissing();
}
