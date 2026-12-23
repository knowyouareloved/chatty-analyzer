// RUMU's on-device database. Everything a user imports lives here and nowhere else.
//
// Versioning: `MIGRATIONS[n]` upgrades a database from version n to n + 1. To change the
// schema, append a migration; never edit one that has shipped.

export const DB_NAME = 'rumu';

export const STORES = {
  /** One record per imported chat: who, when, how many. Small; listed on the chats screen. */
  chats: 'chats',
  /** The parsed messages of a chat in compact column form, keyed by chat id. */
  messages: 'messages',
  /** Computed stats and safety flags of a chat, keyed by chat id. */
  stats: 'stats',
  /** App settings (language, age confirmation), keyed by setting name. */
  settings: 'settings',
  /** Per chat: the agreement to send its request to the narrator, keyed by chat id. */
  consents: 'consents',
  /** Per chat: the written report that passed the check, keyed by chat id. */
  narratives: 'narratives',
  /** Replies that were asked for, shown and kept: what was sent, what came back, the thumbs.
   *  Keyed by an id of its own; `chatId` is null for a message that belongs to no stored chat. */
  replies: 'replies',
  /** Per chat: the agreement to send parts of it for replies without showing them each time. */
  replyConsents: 'replyConsents',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];
export const ALL_STORES: readonly StoreName[] = Object.values(STORES);

type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

export const MIGRATIONS: readonly Migration[] = [
  // 0 -> 1: the section-1 schema.
  (db) => {
    const chats = db.createObjectStore(STORES.chats, { keyPath: 'id' });
    chats.createIndex('importedAt', 'importedAt');
    db.createObjectStore(STORES.messages, { keyPath: 'chatId' });
    db.createObjectStore(STORES.stats, { keyPath: 'chatId' });
    db.createObjectStore(STORES.settings, { keyPath: 'name' });
  },
  // 1 -> 2: remember, per chat, that the user agreed to what would be sent (section 2).
  (db) => {
    db.createObjectStore(STORES.consents, { keyPath: 'chatId' });
  },
  // 2 -> 3: keep the written report with its chat.
  (db) => {
    db.createObjectStore(STORES.narratives, { keyPath: 'chatId' });
  },
  // 3 -> 4: the reply helper (section 3). A record without a chat is simply not in the index.
  (db) => {
    const replies = db.createObjectStore(STORES.replies, { keyPath: 'id' });
    replies.createIndex('chatId', 'chatId');
    db.createObjectStore(STORES.replyConsents, { keyPath: 'chatId' });
  },
  // 4 -> 5: RUMU is for people of 18 and over now. "I am 17 or older" no longer answers the
  // question, so that answer goes and everyone who gave it is asked once more. Their chats
  // stay. (A new version also makes tabs still running the old app let go and reload.)
  (_db, tx) => {
    tx.objectStore(STORES.settings).delete('ageConfirmedAt');
  },
];

export const DB_VERSION = MIGRATIONS.length;

export function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void {
  for (let v = oldVersion; v < DB_VERSION; v++) MIGRATIONS[v]!(db, tx);
}
