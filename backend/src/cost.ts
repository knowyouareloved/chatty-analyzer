// Money, in whole millionths of a US dollar so that adding up never drifts. A price in dollars
// per million tokens is the same number in millionths of a dollar per token.
import type { Config } from './config.ts';
import type { Usage } from './upstream.ts';

type Prices = Pick<Config, 'priceIn' | 'priceOut'>;

/** What a finished call cost, rounded up. */
export const costOf = (usage: Usage, { priceIn, priceOut }: Prices): number =>
  Math.ceil(usage.input_tokens * priceIn + usage.output_tokens * priceOut);

/** The most input tokens a request body can be, guessed high: one token for every two bytes of
 *  text. A picture is not counted by its bytes but by its pixels. If a request ever beats this,
 *  the real usage is what gets counted afterwards. */
export function inputAtMost(body: string, image?: { data: string; tokensAtMost: number }): number {
  const bytes = new TextEncoder().encode(body).length - (image?.data.length ?? 0);
  return Math.ceil(bytes / 2) + (image?.tokensAtMost ?? 0);
}

/** The most tokens a picture of this size can be. The provider's published rule of thumb is
 *  one token for about 750 pixels (from memory: verify, see docs/BACKEND.md); a third is added. */
export const imageTokensAtMost = (width: number, height: number): number => Math.ceil((width * height) / 500);
