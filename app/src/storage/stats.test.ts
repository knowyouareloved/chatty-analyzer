import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection } from './connection';
import { statsFixture } from './fixtures.test-util';
import type { StatsRecord } from './records';
import { getStats, saveStats } from './stats';

const record = (over: Partial<StatsRecord> = {}): StatsRecord => ({
  chatId: 'one',
  me: 'Leo Brandt',
  stats: statsFixture(),
  flags: [{ flag: 'control', count: 2, firstIso: '2025-01-10T11:11:00', lastIso: '2025-01-11T09:00:00' }],
  computedAt: 5,
  ...over,
});

describe('stored stats', () => {
  it('reads back exactly what was saved, flags included', async () => {
    const c = new Connection(new IDBFactory());
    await saveStats(c, record());
    expect(await getStats(c, 'one')).toEqual(record());
    await c.close();
  });

  it('replaces the stats of a chat when they are recomputed', async () => {
    const c = new Connection(new IDBFactory());
    await saveStats(c, record());
    await saveStats(c, record({ me: 'Maya Ortiz', stats: statsFixture('Leo Brandt', 'Maya Ortiz'), computedAt: 9 }));
    const got = await getStats(c, 'one');
    expect(got?.me).toBe('Maya Ortiz');
    expect(got?.stats.people).toEqual({ A: 'Leo Brandt', B: 'Maya Ortiz' });
    await c.close();
  });

  it('returns undefined when nothing was computed yet', async () => {
    const c = new Connection(new IDBFactory());
    expect(await getStats(c, 'one')).toBeUndefined();
    await c.close();
  });
});
