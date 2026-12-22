import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { APP, settings } from './helpers/env.ts';

describe('readConfig', () => {
  it('needs only origins, a key and prices; the rest has careful defaults', () => {
    expect(readConfig(settings())).toEqual({
      enabled: true, origins: [APP], apiKey: 'test-key', model: 'claude-sonnet-5-6', apiVersion: '2026-10-21',
      maxOutputTokens: 12000, timeoutMs: 120000, priceIn: 2, priceOut: 10, budgetMicroUsd: 1_000_000,
      perHour: 5, perDay: 15, missing: [], unpriced: [],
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
    const c = readConfig(settings({ DAILY_BUDGET_USD: '0', CLIENT_PER_HOUR: '0' }));
    expect([c.budgetMicroUsd, c.perHour, c.missing, c.unpriced]).toEqual([0, 0, [], []]);
  });

  it('can be switched off, and treats a mistyped limit as missing instead of unlimited', () => {
    expect(readConfig(settings({ NARRATIVE: 'OFF' })).enabled).toBe(false);
    expect(readConfig(settings({ CLIENT_PER_DAY: 'lots' })).missing).toEqual(['CLIENT_PER_DAY']);
  });
});
