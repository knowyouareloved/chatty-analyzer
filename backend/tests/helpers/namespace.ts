// A Durable Object namespace with one Ledger behind it, reached the way the Worker reaches it.
import { Ledger } from '../../src/ledger.ts';
import { FakeStorage } from './storage.ts';

export function fakeLedger(storage = new FakeStorage()) {
  const objects = new Map<string, Ledger>();
  let alive = { yes: true };
  /** The storage as one running object sees it: gone from the moment that object is stopped. */
  const seenBy = (me: { yes: boolean }): DurableObjectStorage =>
    new Proxy(storage, {
      get(target, name) {
        const value: unknown = Reflect.get(target, name);
        if (typeof value !== 'function') return value;
        return async (...args: unknown[]) => {
          if (!me.yes) throw new Error('the object was stopped');
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    }) as unknown as DurableObjectStorage;

  const namespace = {
    idFromName: (name: string) => name,
    get: (id: string) => {
      let object = objects.get(id);
      if (!object) objects.set(id, (object = new Ledger({ storage: seenBy(alive) })));
      const it = object;
      return { fetch: (url: string, init: RequestInit) => it.fetch(new Request(url, init)) };
    },
  };
  /** What the runtime may do at any time: stop the object, in the middle of whatever it is
   *  doing. The next request starts a new one, which knows only what was stored. */
  const restart = () => {
    alive.yes = false;
    alive = { yes: true };
    objects.clear();
  };
  return { storage, objects, restart, namespace: namespace as unknown as DurableObjectNamespace };
}
