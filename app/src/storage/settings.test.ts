import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection } from './connection';
import { getSettings, setSetting } from './settings';

describe('stored settings', () => {
  it('starts empty: nothing is chosen until the user chooses', async () => {
    const c = new Connection(new IDBFactory());
    expect(await getSettings(c)).toEqual({});
    await c.close();
  });

  it('sets settings one at a time and reads them as one object', async () => {
    const c = new Connection(new IDBFactory());
    await setSetting(c, 'language', 'ja');
    await setSetting(c, 'ageConfirmed', { age: 18, at: 123 });
    expect(await getSettings(c)).toEqual({ language: 'ja', ageConfirmed: { age: 18, at: 123 } });
    await c.close();
  });

  it('overwrites a setting', async () => {
    const c = new Connection(new IDBFactory());
    await setSetting(c, 'language', 'ja');
    await setSetting(c, 'language', 'es');
    expect((await getSettings(c)).language).toBe('es');
    await c.close();
  });

  it('removes a setting when set to undefined', async () => {
    const c = new Connection(new IDBFactory());
    await setSetting(c, 'language', 'ja');
    await setSetting(c, 'language', undefined);
    expect(await getSettings(c)).toEqual({});
    await c.close();
  });
});
