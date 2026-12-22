import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection } from './connection';
import { chatRecord } from './fixtures.test-util';
import { openDatabase, requestToPromise } from './idb';
import { ALL_STORES, DB_VERSION, MIGRATIONS, STORES, upgrade } from './schema';

/** A database as an older version of the app left it: only the first `version` migrations. */
async function databaseAt(factory: IDBFactory, name: string, version: number): Promise<IDBDatabase> {
  return openDatabase(factory, name, version, {
    upgrade: (db, oldVersion, tx) => {
      for (let v = oldVersion; v < version; v++) MIGRATIONS[v]!(db, tx);
    },
  });
}

describe('schema migrations', () => {
  it('are append-only: version 1 is still the four section-1 stores', async () => {
    const db = await databaseAt(new IDBFactory(), 'v1', 1);
    expect(Array.from(db.objectStoreNames).sort()).toEqual(['chats', 'messages', 'settings', 'stats']);
    expect(db.transaction('chats').objectStore('chats').indexNames.contains('importedAt')).toBe(true);
    db.close();
  });

  it('adds the consent store in version 2 and the narrative store in version 3', async () => {
    const v2 = await databaseAt(new IDBFactory(), 'v2', 2);
    expect(Array.from(v2.objectStoreNames)).toContain('consents');
    expect(Array.from(v2.objectStoreNames)).not.toContain('narratives');
    v2.close();
    const v3 = await databaseAt(new IDBFactory(), 'v3', 3);
    expect(Array.from(v3.objectStoreNames)).toContain('narratives');
    v3.close();
    expect(DB_VERSION).toBe(3);
  });

  it('upgrades a section-1 database in place and keeps what was stored', async () => {
    const factory = new IDBFactory();
    const old = await databaseAt(factory, 'rumu', 1);
    const tx = old.transaction(['chats', 'settings'], 'readwrite');
    tx.objectStore('chats').put(chatRecord('kept'));
    tx.objectStore('settings').put({ name: 'ageConfirmedAt', value: 7 });
    await new Promise<void>((done) => (tx.oncomplete = () => done()));
    old.close();

    const c = new Connection(factory);
    const names = await c.run(STORES.settings, 'readonly', (t) => Array.from(t.db.objectStoreNames));
    expect(names.sort()).toEqual([...ALL_STORES].sort());
    const chat = await c.run(STORES.chats, 'readonly', (t) => requestToPromise(t.objectStore(STORES.chats).get('kept')));
    expect(chat).toEqual(chatRecord('kept'));
    const age = await c.run(STORES.settings, 'readonly', (t) => requestToPromise(t.objectStore(STORES.settings).get('ageConfirmedAt')));
    expect(age).toEqual({ name: 'ageConfirmedAt', value: 7 });
    await c.close();
  });

  it('runs only the migrations a database has not had yet', () => {
    const made: string[] = [];
    const db = { createObjectStore: (name: string) => (made.push(name), { createIndex: () => undefined }) } as unknown as IDBDatabase;
    upgrade(db, 1, {} as IDBTransaction);
    expect(made).toEqual(['consents', 'narratives']);
  });
});
