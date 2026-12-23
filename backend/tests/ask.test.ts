import { describe, expect, it, vi } from 'vitest';
import { ask } from '../src/ask.ts';
import { readConfig } from '../src/config.ts';
import { ApiError } from '../src/errors.ts';
import { PREPARE } from '../src/jobs.ts';
import { LedgerClient } from '../src/ledger.ts';
import type { LogLine } from '../src/log.ts';
import { settings } from './helpers/env.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { sampleRequest } from './helpers/request.ts';

function setUp(change = {}, answer: () => Promise<Response> = async () => Response.json(modelMessage())) {
  const { namespace, storage } = fakeLedger();
  const facts: Partial<LogLine> = {};
  const fetcher = vi.fn(answer);
  const context = { config: readConfig(settings(change)), ledger: new LedgerClient(namespace), fetcher: fetcher as unknown as typeof fetch, address: '203.0.113.7', facts };
  const run = () => ask('narrative', PREPARE.narrative(sampleRequest()).question, context).catch((e: unknown) => { if (e instanceof ApiError) return e; throw e; });
  return { run, context, facts, fetcher, spent: () => (storage.data.get('day') as { spent: number } | undefined)?.spent };
}

describe('ask', () => {
  it('returns what the model wrote, unchecked, and pays exactly for it', async () => {
    const t = setUp();
    expect(await t.run()).toEqual({
      json: { v: 1, lang: 'en', headline: 'h', sections: [] }, model: 'the-model', usage: { input_tokens: 3000, output_tokens: 2000 },
    });
    expect(t.spent()).toBe(26_000);
    expect(t.facts).toEqual({ upstream_status: 200, cost_micro_usd: 26_000, input_tokens: 3000, output_tokens: 2000 });
  });

  it('stops a client at its limit without calling the model', async () => {
    const t = setUp({ NARRATIVE_PER_HOUR: '1' });
    await t.run();
    expect(await t.run()).toMatchObject({ code: 'rate_limited', scope: 'hour', retryAfterS: expect.any(Number) });
    expect(t.fetcher).toHaveBeenCalledTimes(1);
  });

  it('stops at the daily cap without calling the model', async () => {
    // 12,000 tokens of output at $10 per million need $0.12 set aside.
    const t = setUp({ DAILY_BUDGET_USD: '0.1' });
    expect(await t.run()).toMatchObject({ code: 'budget_exhausted', retryAfterS: expect.any(Number) });
    expect(t.fetcher).not.toHaveBeenCalled();
  });

  it('pays nothing for a refused call, and the worst for one that never answered', async () => {
    const refused = setUp({}, async () => new Response(null, { status: 401 }));
    expect(await refused.run()).toMatchObject({ code: 'upstream_failed' });
    expect(refused.spent()).toBe(0);

    const lost = setUp({}, async () => { throw new TypeError('gone'); });
    expect(await lost.run()).toMatchObject({ code: 'upstream_failed' });
    expect(lost.spent()).toBeGreaterThan(120_000);
    expect(lost.facts.upstream_status).toBe(0);
  });

  it('pays for a model that declined', async () => {
    const t = setUp({}, async () => Response.json(modelMessage({ stop_reason: 'refusal' })));
    expect(await t.run()).toMatchObject({ code: 'refused', status: 422 });
    expect(t.spent()).toBe(26_000);
  });

  it('spends nothing when the ledger cannot be reached', async () => {
    const t = setUp();
    t.context.ledger.admit = async () => { throw new Error('down'); };
    expect(await t.run()).toMatchObject({ code: 'budget_exhausted' });
    expect(t.fetcher).not.toHaveBeenCalled();
    expect(t.facts.fault).toBe('ledger');
  });

  it('still delivers when only the settling fails; the worst case stays counted', async () => {
    const t = setUp();
    t.context.ledger.settle = async () => { throw new Error('down'); };
    expect(await t.run()).toMatchObject({ model: 'the-model' });
    expect(t.facts.fault).toBe('settle');
    expect(t.spent()).toBeGreaterThan(120_000);
  });
});
