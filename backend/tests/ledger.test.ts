import { beforeEach, describe, expect, it } from 'vitest';
import { LedgerBook } from '../src/ledger.ts';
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
const limits = { perHour: 2, perDay: 3 };
const admit = (network = '203.0.113.7', change = {}) => book.admit({ network, ...limits, ...change });

describe('ledger: how often a client may ask', () => {
  it('stops a client at its hourly limit and says when to come back', async () => {
    expect([await admit(), await admit()]).toEqual([{ ok: true }, { ok: true }]);
    expect(await admit()).toEqual({ ok: false, reason: 'rate_limited', retryAfterS: 45 * 60 });
    expect(await admit('198.51.100.1')).toEqual({ ok: true });
  });

  it('opens again with the next hour, until the daily limit', async () => {
    await admit();
    await admit();
    now = at('11:00:00');
    expect(await admit()).toEqual({ ok: true });
    now = at('12:00:00');
    expect(await admit()).toEqual({ ok: false, reason: 'rate_limited', retryAfterS: 12 * 3600 });
  });

  it('starts from nothing the next day, with a new salt', async () => {
    await admit();
    const before = [...storage.data.keys()];
    now = at('10:15:00') + 24 * 3_600_000;
    await admit();
    const after = [...storage.data.keys()];
    expect(after).toHaveLength(2);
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
