import { beforeEach, describe, expect, it } from 'vitest';
import { LedgerBook, LedgerClient } from '../src/ledger.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { FakeStorage } from './helpers/storage.ts';

const at = (iso: string) => Date.parse(`2026-12-22T${iso}Z`);
let now: number;
let storage: FakeStorage;
let book: LedgerBook;
beforeEach(() => {
  now = at('10:15:00');
  storage = new FakeStorage();
  book = new LedgerBook(storage.asStorage(), () => now);
});
const limits = { perHour: 2, perDay: 3, worst: 0, budget: 0, clientBudget: 0 };
const admit = (network = '203.0.113.7', change = {}) => book.admit({ job: 'narrative', network, ...limits, ...change });

describe('ledger: how often a client may ask', () => {
  it('stops a client at its hourly limit and says when to come back', async () => {
    expect([await admit(), await admit()]).toEqual([{ ok: true, id: expect.any(String) }, { ok: true, id: expect.any(String) }]);
    expect(await admit()).toEqual({ ok: false, reason: 'rate_limited', scope: 'hour', retryAfterS: 45 * 60 });
    expect(await admit('198.51.100.1')).toMatchObject({ ok: true });
  });

  it('opens again with the next hour, until the daily limit', async () => {
    await admit();
    await admit();
    now = at('11:00:00');
    expect(await admit()).toMatchObject({ ok: true });
    now = at('12:00:00');
    expect(await admit()).toEqual({ ok: false, reason: 'rate_limited', scope: 'day', retryAfterS: 12 * 3600 });
  });

  it('starts from nothing the next day, with a new salt', async () => {
    await admit();
    const before = [...storage.data.keys()];
    now = at('10:15:00') + 24 * 3_600_000;
    await admit();
    const after = [...storage.data.keys()];
    expect(after.filter((k) => k.startsWith('c:'))).toHaveLength(1);
    expect(after.filter((k) => k.startsWith('c:') && before.includes(k))).toEqual([]);
  });

  it('counts requests that arrive together one by one', async () => {
    const all = await Promise.all(Array.from({ length: 6 }, () => admit()));
    expect(all.filter((a) => a.ok)).toHaveLength(2);
  });

  it('never writes the address down', async () => {
    await admit();
    expect(storage.written.join('\n')).not.toContain('203.0.113');
  });
});

describe('ledger: the daily spend cap', () => {
  const money = { perHour: 100, perDay: 100, worst: 40, budget: 100, clientBudget: 1000 };
  const spent = () => (storage.data.get('day') as { spent: number }).spent;
  const ask = async (change = {}) => {
    const a = await book.admit({ job: 'narrative', network: 'n', ...money, ...change });
    return a.ok ? a.id : a;
  };

  it('sets the worst case aside, then counts what was really spent', async () => {
    const id = (await ask()) as string;
    expect(spent()).toBe(40);
    await book.settle(id, 7);
    expect(spent()).toBe(7);
    expect([...storage.data.keys()].some((k) => k.startsWith('r:'))).toBe(false);
  });

  it('refuses a call that could go over the cap, until midnight UTC', async () => {
    for (const id of [await ask(), await ask()]) await book.settle(id as string, 40);
    expect(await ask()).toEqual({ ok: false, reason: 'budget_exhausted', retryAfterS: 13.75 * 3600 });
    expect(await ask({ worst: 20 })).toEqual(expect.any(String));
    now += 24 * 3_600_000;
    expect(await ask()).toEqual(expect.any(String));
  });

  it('says "busy" while the money is only set aside, because most of it comes back', async () => {
    const first = (await ask()) as string;
    await ask();
    expect(await ask()).toEqual({ ok: false, reason: 'busy', retryAfterS: 15 });
    await book.settle(first, 3);
    expect(await ask()).toEqual(expect.any(String));
    expect(storage.data.get('day')).toMatchObject({ spent: 83, held: 80 });
  });

  it('does not let requests that arrive together share the same money', async () => {
    const all = await Promise.all(Array.from({ length: 10 }, () => ask()));
    expect(all.filter((a) => typeof a === 'string')).toHaveLength(2);
    expect(spent()).toBe(80);
  });

  it('does not count a refused request against the client', async () => {
    await ask({ worst: 101, perDay: 1 });
    expect(await ask({ perDay: 1 })).toEqual(expect.any(String));
  });

  it('keeps the worst case for a call that never reports back', async () => {
    await ask();
    expect(spent()).toBe(40);
  });

  it('settles once, and not into another day', async () => {
    const first = (await ask()) as string;
    await book.settle(first, 10);
    await book.settle(first, 10);
    expect(spent()).toBe(10);
    const late = (await ask()) as string;
    now += 24 * 3_600_000;
    await book.settle(late, 10);
    expect(spent()).toBe(0);
  });

  it('stops everything when a real cost went over the guess and the cap', async () => {
    await book.settle((await ask()) as string, 500);
    expect(await ask({ worst: 1 })).toMatchObject({ reason: 'budget_exhausted' });
  });

  it('refuses rather than allows when a number is broken', async () => {
    expect(await ask({ worst: NaN })).toMatchObject({ ok: false });
    expect(await ask({ budget: undefined })).toMatchObject({ ok: false });
  });
});

describe("ledger: one client's part of the day", () => {
  const ask = (network: string, worst = 40, change = {}) => book.admit({ job: 'replies', network, perHour: 100, perDay: 100, worst, budget: 1000, clientBudget: 100, ...change });
  const spentBy = () => [...storage.data].filter(([k]) => k.startsWith('c:')).map(([, v]) => (v as { spent: number }).spent).sort((a, b) => a - b);

  it('stops the one who took it, until midnight UTC, and nobody else', async () => {
    for (const a of [await ask('a'), await ask('a')]) if (a.ok) await book.settle(a.id, 40);
    expect(await ask('a')).toEqual({ ok: false, reason: 'rate_limited', scope: 'day', retryAfterS: 13.75 * 3600 });
    expect(await ask('b')).toMatchObject({ ok: true });
    now += 24 * 3_600_000;
    expect(await ask('a')).toMatchObject({ ok: true });
  });

  it('counts what was really spent, whichever job it was for', async () => {
    const first = await ask('a', 80, { job: 'narrative' });
    expect(await ask('a')).toMatchObject({ ok: false });
    if (first.ok) await book.settle(first.id, 5);
    expect(spentBy()).toEqual([5]);
    expect(await ask('a', 90)).toMatchObject({ ok: true });
  });

  it('gives the money back to the client who had it set aside, not to who asked last', async () => {
    const [a] = [await ask('a', 60), await ask('b', 30)];
    if (a?.ok) await book.settle(a.id, 1);
    expect(spentBy()).toEqual([1, 30]);
  });

  it('refuses when the number is broken', async () => {
    expect(await ask('a', 1, { clientBudget: undefined })).toMatchObject({ ok: false });
    expect(await ask('a', 1, { clientBudget: NaN })).toMatchObject({ ok: false });
  });
});

describe('ledger: forgetting', () => {
  it('sets an alarm for midnight UTC and then deletes everything', async () => {
    await admit();
    expect(new Date(storage.alarm ?? 0).toISOString()).toBe('2026-12-23T00:00:00.000Z');
    now = storage.alarm ?? 0;
    await book.forget();
    expect(storage.data.size).toBe(0);
  });

  it('does not delete a day that is not over', async () => {
    await admit();
    await book.forget();
    expect(storage.data.size).toBeGreaterThan(0);
  });
});

describe('ledger: as a Durable Object', () => {
  const ask = { job: 'narrative' as const, network: 'n', perHour: 5, perDay: 5, worst: 10, budget: 15, clientBudget: 100 };

  it('is one object for every request, reached through fetch', async () => {
    const { namespace, objects, storage: s } = fakeLedger();
    const client = new LedgerClient(namespace);
    const first = await client.admit(ask);
    expect(first).toEqual({ ok: true, id: expect.any(String) });
    expect(await client.admit(ask)).toMatchObject({ ok: false, reason: 'busy' });
    if (first.ok) await client.settle(first.id, 3);
    expect(s.data.get('day')).toMatchObject({ spent: 3 });
    expect([...objects.keys()]).toEqual(['ledger']);
    await objects.get('ledger')?.alarm();
  });

  it('throws when the object fails, so that nobody mistakes it for a yes', async () => {
    const broken = { idFromName: () => 'x', get: () => ({ fetch: async () => new Response(null, { status: 500 }) }) };
    await expect(new LedgerClient(broken as unknown as DurableObjectNamespace).admit(ask)).rejects.toThrow('ledger answered 500');
  });
});
