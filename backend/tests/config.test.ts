import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { APP, settings } from './helpers/env.ts';

describe('readConfig', () => {
  it('needs only origins, a key and prices; the rest has careful defaults', () => {
    expect(readConfig(settings())).toEqual({
      jobs: {
        narrative: { enabled: true, maxOutputTokens: 12000, timeoutMs: 120000, effort: '', perHour: 5, perDay: 15, tooSmall: null },
        replies: { enabled: true, maxOutputTokens: 4000, timeoutMs: 60000, effort: '', perHour: 40, perDay: 80, tooSmall: null },
        screenshot: { enabled: true, maxOutputTokens: 4000, timeoutMs: 60000, effort: '', perHour: 15, perDay: 30, tooSmall: null },
      },
      origins: [APP], apiKey: 'test-key', model: 'claude-sonnet-5-6', apiVersion: '2026-10-21',
      priceIn: 2, priceOut: 10, budgetMicroUsd: 1_000_000, clientBudgetMicroUsd: 400_000, missing: [], unpriced: [],
    });
  });

  it('names what is missing on a fresh deploy, and never invents a price', () => {
    const c = readConfig({});
    expect(c.missing).toEqual(['ALLOWED_ORIGINS', 'ANTHROPIC_API_KEY']);
    expect(c.unpriced).toEqual(['PRICE_INPUT_USD_PER_MTOK', 'PRICE_OUTPUT_USD_PER_MTOK']);
  });

  it.each(['0', '-3', 'three', '3,00', '$3', 'NaN', 'Infinity', '1e3'])('does not accept %s as a price', (price) => {
    expect(readConfig(settings({ PRICE_OUTPUT_USD_PER_MTOK: price })).unpriced).toEqual(['PRICE_OUTPUT_USD_PER_MTOK']);
  });

  it('reads zero as zero: no budget, no requests', () => {
    const c = readConfig(settings({ DAILY_BUDGET_USD: '0', NARRATIVE_PER_HOUR: '0' }));
    expect([c.budgetMicroUsd, c.jobs.narrative.perHour, c.missing, c.unpriced]).toEqual([0, 0, [], []]);
  });

  it('notices a limit that is too small for even one call', () => {
    // 12,000 tokens of output at $10 per million are 12 cents, 4,000 are 4.
    const small = (change: object) => Object.values(readConfig(settings(change)).jobs).map((j) => j.tooSmall);
    expect(small({ DAILY_BUDGET_USD: '0.11' })).toEqual(['DAILY_BUDGET_USD', null, null]);
    expect(small({ CLIENT_DAILY_USD: '0.11' })).toEqual(['CLIENT_DAILY_USD', null, null]);
    expect(small({ PRICE_OUTPUT_USD_PER_MTOK: '75' })).toEqual(['CLIENT_DAILY_USD', null, null]);
    expect(small({ CLIENT_DAILY_USD: '0' })).toEqual(['CLIENT_DAILY_USD', 'CLIENT_DAILY_USD', 'CLIENT_DAILY_USD']);
  });

  it('switches a job off by any word but "on", and treats a mistyped limit as missing instead of unlimited', () => {
    for (const word of ['off', 'OFF', 'of', 'false', '0']) expect(readConfig(settings({ NARRATIVE: word })).jobs.narrative.enabled, word).toBe(false);
    expect(readConfig(settings({ NARRATIVE: ' On ' })).jobs.narrative.enabled).toBe(true);
    expect(readConfig(settings({ NARRATIVE_PER_DAY: 'lots' })).missing).toEqual(['NARRATIVE_PER_DAY']);
    expect(readConfig(settings({ REPLIES_EFFORT: 'a little' })).missing).toEqual(['REPLIES_EFFORT']);
  });
});
