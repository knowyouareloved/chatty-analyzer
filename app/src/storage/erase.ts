import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { SettingRecord } from './records';
import { forgetChatReplies } from './replies';
import { ALL_STORES, STORES } from './schema';

/** Delete one chat: its summary, its messages, its stats, the consents given for it, its
 *  written report and the replies asked from it, in one transaction. */
export function deleteChat(c: Connection, chatId: string): Promise<void> {
  const stores = [STORES.chats, STORES.messages, STORES.stats, STORES.consents, STORES.narratives, STORES.replies, STORES.replyConsents, STORES.settings];
  return c.run(stores, 'readwrite', async (tx) => {
    tx.objectStore(STORES.chats).delete(chatId);
    tx.objectStore(STORES.messages).delete(chatId);
    tx.objectStore(STORES.stats).delete(chatId);
    tx.objectStore(STORES.consents).delete(chatId);
    tx.objectStore(STORES.narratives).delete(chatId);
    await forgetChatReplies(tx, chatId);
    // Do not leave a pointer to a chat that no longer exists.
    const settings = tx.objectStore(STORES.settings);
    const last = await requestToPromise<SettingRecord | undefined>(settings.get('lastChatId'));
    if (last?.value === chatId) settings.delete('lastChatId');
  });
}

export interface EraseResult {
  /** Every store was emptied. This is the guarantee the user is given. */
  cleared: true;
  /** The database itself was also removed (false when another tab holds it open). */
  databaseRemoved: boolean;
}

/**
 * Delete everything RUMU has stored on this device: chats, messages, stats, consents,
 * written reports, replies and settings.
 * First every store is emptied in one transaction (all or nothing), then the database itself
 * is removed. If another tab blocks the removal the data is still gone.
 */
export async function deleteEverything(c: Connection): Promise<EraseResult> {
  await c.run(ALL_STORES, 'readwrite', (tx) => {
    for (const name of ALL_STORES) tx.objectStore(name).clear();
  });
  let databaseRemoved = false;
  try {
    databaseRemoved = await c.destroy();
  } catch {
    databaseRemoved = false;
  }
  return { cleared: true, databaseRemoved };
}
