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
];

export const DB_VERSION = MIGRATIONS.length;

export function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void {
  for (let v = oldVersion; v < DB_VERSION; v++) MIGRATIONS[v]!(db, tx);
}
