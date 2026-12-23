import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { ConsentRecord } from './records';
import { STORES } from './schema';
import { STILL_STORES, stillThere } from './still';

/** Remember that the user agreed to send exactly this request for this chat. */
export function saveConsent(c: Connection, record: ConsentRecord): Promise<void> {
  return c.run(STORES.consents, 'readwrite', (tx) => {
    tx.objectStore(STORES.consents).put(record);
  });
}

/** The same, but only for a chat that is still stored (see saveNarrativeForChat): an
 *  agreement for a deleted chat would be an agreement nobody can see or take back. */
export function saveConsentForChat(c: Connection, record: ConsentRecord, me?: string | null): Promise<void> {
  return c.run([...STILL_STORES, STORES.consents], 'readwrite', async (tx) => {
    await stillThere(tx, { chatId: record.chatId, me });
    tx.objectStore(STORES.consents).put(record);
  });
}

export function getConsent(c: Connection, chatId: string): Promise<ConsentRecord | undefined> {
  return c.run(STORES.consents, 'readonly', (tx) =>
    requestToPromise<ConsentRecord | undefined>(tx.objectStore(STORES.consents).get(chatId)),
  );
}

/** Every chat the user has agreed for, oldest agreement first (the settings screen lists them). */
export async function listConsents(c: Connection): Promise<ConsentRecord[]> {
  const all = await c.run(STORES.consents, 'readonly', (tx) =>
    requestToPromise<ConsentRecord[]>(tx.objectStore(STORES.consents).getAll()),
  );
  return all.sort((a, b) => a.agreedAt - b.agreedAt);
}

/** Withdraw the agreement for one chat: the app asks again before sending anything from it. */
export function deleteConsent(c: Connection, chatId: string): Promise<void> {
  return c.run(STORES.consents, 'readwrite', (tx) => {
    tx.objectStore(STORES.consents).delete(chatId);
  });
}

/**
 * Does a stored agreement cover what would be sent now? Only when the text is the very same:
 * agreeing to one request is not agreeing to a different one, nor to another reader.
 */
export function consentCovers(record: ConsentRecord | undefined, requestJson: string, to: string): boolean {
  return record !== undefined && record.request === requestJson && record.to === to;
}
