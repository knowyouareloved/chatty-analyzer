import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection, StorageUnavailable } from './connection';
import { openDatabase, requestToPromise } from './idb';
import { ALL_STORES, DB_NAME, DB_VERSION, MIGRATIONS, STORES } from './schema';

describe('storage connection', () => {
  it('creates every store of the current schema on first use', async () => {
    const factory = new IDBFactory();
    const c = new Connection(factory);
    const names = await c.run(STORES.settings, 'readonly', (tx) => Array.from(tx.db.objectStoreNames));
    expect(names.sort()).toEqual([...ALL_STORES].sort());
    expect(DB_VERSION).toBe(MIGRATIONS.length);
    await c.close();
  });

  it('commits what a transaction wrote before resolving', async () => {
    const c = new Connection(new IDBFactory());
    await c.run(STORES.settings, 'readwrite', (tx) => {
      tx.objectStore(STORES.settings).put({ name: 'language', value: 'ja' });
    });
    const got = await c.run(STORES.settings, 'readonly', (tx) =>
      requestToPromise(tx.objectStore(STORES.settings).get('language')),
    );
    expect(got).toEqual({ name: 'language', value: 'ja' });
    await c.close();
  });

  it('rolls the whole transaction back when the work throws', async () => {
    const c = new Connection(new IDBFactory());
    await expect(
      c.run(STORES.settings, 'readwrite', (tx) => {
        tx.objectStore(STORES.settings).put({ name: 'language', value: 'es' });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const count = await c.run(STORES.settings, 'readonly', (tx) =>
      requestToPromise(tx.objectStore(STORES.settings).count()),
    );
    expect(count).toBe(0);
    await c.close();
  });

  it('reopens after close', async () => {
    const c = new Connection(new IDBFactory());
    await c.run(STORES.settings, 'readonly', () => undefined);
    await c.close();
    await expect(c.run(STORES.settings, 'readonly', () => 'again')).resolves.toBe('again');
    await c.close();
  });

  it('reopens after another connection forced it closed', async () => {
    const factory = new IDBFactory();
    const c = new Connection(factory, 'other');
    await c.run(STORES.settings, 'readonly', () => undefined);
    // Simulate a second tab touching the same database at a newer version, then going away.
    const newer = await openDatabase(factory, 'other', DB_VERSION + 1, { upgrade: () => undefined });
    newer.close();
    // Our schema version is now older than the database: opening must fail cleanly, not hang.
    await expect(c.run(STORES.settings, 'readonly', () => 1)).rejects.toBeInstanceOf(StorageUnavailable);
  });

  it('destroys the database and can start again from empty', async () => {
    const factory = new IDBFactory();
    const c = new Connection(factory);
    await c.run(STORES.settings, 'readwrite', (tx) => {
      tx.objectStore(STORES.settings).put({ name: 'language', value: 'ja' });
    });
    expect(await c.destroy()).toBe(true);
    expect((await factory.databases()).map((d) => d.name)).not.toContain(DB_NAME);
    const count = await c.run(STORES.settings, 'readonly', (tx) =>
      requestToPromise(tx.objectStore(STORES.settings).count()),
    );
    expect(count).toBe(0);
    await c.close();
  });

  it('reports unavailable storage as StorageUnavailable', async () => {
    const broken = {
      open() {
        throw new DOMException('denied', 'SecurityError');
      },
    } as unknown as IDBFactory;
    const c = new Connection(broken);
    await expect(c.run(STORES.settings, 'readonly', () => 1)).rejects.toBeInstanceOf(StorageUnavailable);
  });
});
