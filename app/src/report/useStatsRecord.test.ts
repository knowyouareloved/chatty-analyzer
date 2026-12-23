import { describe, expect, it } from 'vitest';
import { realCore } from '../engine/real-core';
import { compact, statsFixture } from '../storage/fixtures.test-util';
import { chatRecord } from '../storage/fixtures.test-util';
import { testEngine, testServices } from '../test/app';
import { withDerived } from './useStatsRecord';

/** Stats as section 1 stored them: no derived numbers. */
function sectionOneStats() {
  const { derived: _derived, ...stats } = statsFixture();
  return stats;
}

describe('withDerived', () => {
  it('counts a chat stored by an earlier version again, once, and keeps the result', async () => {
    const services = testServices({ engine: testEngine(realCore) });
    await services.storage.saveChat(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }), compact());
    const old = { chatId: 'one', me: 'Leo Brandt', stats: sectionOneStats(), flags: [], computedAt: 1 };
    await services.storage.saveStats(old);
    const fresh = await withDerived(services, old);
    expect(fresh.stats.derived!.weekdays.A).toHaveLength(7);
    expect(fresh.stats.people).toEqual({ A: 'Maya Ortiz', B: 'Leo Brandt' });
    expect((await services.storage.getStats('one'))!.stats.derived).toBeDefined();
    // Already up to date: the very same record comes back.
    expect(await withDerived(services, fresh)).toBe(fresh);
  });

  it('writes nothing when the chat was deleted while it was being counted', async () => {
    const services = testServices({ engine: testEngine(realCore) });
    await services.storage.saveChat(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }), compact());
    const old = { chatId: 'one', me: 'Leo Brandt', stats: sectionOneStats(), flags: [], computedAt: 1 };
    const analyze = services.engine.analyze;
    services.engine.analyze = async (...job) => {
      const counted = await analyze(...job);
      await services.storage.deleteEverything();
      return counted;
    };
    expect(await withDerived(services, old)).toBe(old);
    expect(await services.storage.getStats('one')).toBeUndefined();
  });

  it('keeps the older numbers when the messages are gone', async () => {
    const services = testServices();
    const old = { chatId: 'gone', me: null, stats: sectionOneStats(), flags: [], computedAt: 1 };
    expect(await withDerived(services, old)).toBe(old);
  });
});
