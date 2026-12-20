import type { Connection } from './connection';
import { requestToPromise } from './idb';
import type { SettingRecord, Settings } from './records';
import { STORES } from './schema';

/** Every stored setting as one object; keys never chosen are simply absent. */
export async function getSettings(c: Connection): Promise<Settings> {
  const records = await c.run(STORES.settings, 'readonly', (tx) =>
    requestToPromise<SettingRecord[]>(tx.objectStore(STORES.settings).getAll()),
  );
  const out: Record<string, unknown> = {};
  for (const r of records) out[r.name] = r.value;
  return out as Settings;
}

/** Set one setting, or remove it by passing undefined (back to "not chosen"). */
export function setSetting<K extends keyof Settings>(c: Connection, name: K, value: Settings[K]): Promise<void> {
  return c.run(STORES.settings, 'readwrite', (tx) => {
    const store = tx.objectStore(STORES.settings);
    if (value === undefined) store.delete(name);
    else store.put({ name, value });
  });
}
