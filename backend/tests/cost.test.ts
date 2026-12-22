import { describe, expect, it } from 'vitest';
import { costOf, worstCost } from '../src/cost.ts';

const prices = { priceIn: 2, priceOut: 10 };

describe('cost', () => {
  it('multiplies tokens by dollars per million', () => {
    // 3,000 tokens in at $2 per million = $0.006; 2,000 out at $10 per million = $0.020.
    expect(costOf({ input_tokens: 3000, output_tokens: 2000 }, prices)).toBe(26_000);
    expect(costOf({ input_tokens: 0, output_tokens: 0 }, prices)).toBe(0);
  });

  it('rounds up, never down', () => {
    expect(costOf({ input_tokens: 1, output_tokens: 0 }, { priceIn: 0.25, priceOut: 1 })).toBe(1);
  });

  it('sets aside the whole output limit and a high guess for the input, in bytes', () => {
    const call = { url: '', headers: {}, body: '日本' }; // 6 bytes
    expect(worstCost(call, { ...prices, maxOutputTokens: 100 })).toBe(3 * 2 + 100 * 10);
  });
});
