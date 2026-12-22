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
];

export const DB_VERSION = MIGRATIONS.length;

export function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void {
  for (let v = oldVersion; v < DB_VERSION; v++) MIGRATIONS[v]!(db, tx);
}
