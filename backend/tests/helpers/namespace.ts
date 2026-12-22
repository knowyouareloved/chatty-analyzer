// A Durable Object namespace with one Ledger behind it, reached the way the Worker reaches it.
import { Ledger } from '../../src/ledger.ts';
import { FakeStorage } from './storage.ts';

export function fakeLedger(storage = new FakeStorage()) {
  const objects = new Map<string, Ledger>();
  const namespace = {
    idFromName: (name: string) => name,
    get: (id: string) => {
      let object = objects.get(id);
      if (!object) objects.set(id, (object = new Ledger({ storage: storage.asStorage() as DurableObjectStorage })));
      const it = object;
      return { fetch: (url: string, init: RequestInit) => it.fetch(new Request(url, init)) };
    },
  };
  return { storage, objects, namespace: namespace as unknown as DurableObjectNamespace };
}
