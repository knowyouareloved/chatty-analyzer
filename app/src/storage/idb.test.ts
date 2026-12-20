import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { deleteDatabase, openDatabase, requestToPromise, transactionDone } from './idb';

const open = (factory: IDBFactory, version = 1) =>
  openDatabase(factory, 'idb-test', version, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) db.createObjectStore('things');
      if (oldVersion < 2 && version >= 2) db.createObjectStore('more');
    },
  });

describe('idb helpers', () => {
  it('opens a database and runs the upgrade once', async () => {
    const factory = new IDBFactory();
    const db = await open(factory);
    expect(Array.from(db.objectStoreNames)).toEqual(['things']);
    db.close();
    const again = await open(factory);
    expect(again.version).toBe(1);
    again.close();
  });

  it('passes the old version to the upgrade so migrations can be incremental', async () => {
    const factory = new IDBFactory();
    (await open(factory, 1)).close();
    const db = await open(factory, 2);
    expect(Array.from(db.objectStoreNames).sort()).toEqual(['more', 'things']);
    db.close();
  });

  it('turns requests and transactions into promises', async () => {
    const db = await open(new IDBFactory());
    const tx = db.transaction('things', 'readwrite');
    tx.objectStore('things').put({ a: 1 }, 'k');
    await transactionDone(tx);
    const value = await requestToPromise(db.transaction('things').objectStore('things').get('k'));
    expect(value).toEqual({ a: 1 });
    db.close();
  });

  it('rejects when a transaction aborts', async () => {
    const db = await open(new IDBFactory());
    const tx = db.transaction('things', 'readwrite');
    const done = transactionDone(tx);
    tx.abort();
    await expect(done).rejects.toBeDefined();
    db.close();
  });

  it('closes the connection and tells the owner when another connection upgrades', async () => {
    const factory = new IDBFactory();
    let told = 0;
    await openDatabase(factory, 'idb-test', 1, {
      upgrade: (db) => void db.createObjectStore('things'),
      onVersionChange: () => void told++,
    });
    const upgraded = await open(factory, 2);
    expect(told).toBe(1);
    upgraded.close();
  });

  it('deletes a database', async () => {
    const factory = new IDBFactory();
    (await open(factory)).close();
    expect(await deleteDatabase(factory, 'idb-test')).toBe(true);
    const names = (await factory.databases()).map((d) => d.name);
    expect(names).not.toContain('idb-test');
  });
});
