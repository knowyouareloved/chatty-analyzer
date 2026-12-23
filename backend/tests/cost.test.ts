import { describe, expect, it } from 'vitest';
import { costOf, imageTokensAtMost, inputAtMost } from '../src/cost.ts';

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

  it('guesses the input high: one token for every two bytes', () => {
    expect(inputAtMost('日本')).toBe(3); // 6 bytes
  });

  it('counts a picture by its pixels, and only what is around it by its bytes', () => {
    const data = 'A'.repeat(400_000);
    expect(inputAtMost(`{"text":"four","data":"${data}"}`, { data, tokensAtMost: 1500 })).toBe(13 + 1500);
    // Above the provider's rule of thumb, one token for 750 pixels, for every size taken.
    for (const [w, h] of [[32, 32], [723, 1568], [2000, 2000]] as const) expect(imageTokensAtMost(w, h)).toBeGreaterThan((w * h) / 750);
  });
});
