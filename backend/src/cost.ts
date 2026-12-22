// Money, in whole millionths of a US dollar so that adding up never drifts. A price in dollars
// per million tokens is the same number in millionths of a dollar per token.
import type { Config } from './config.ts';
import type { ModelCall, Usage } from './upstream.ts';

type Prices = Pick<Config, 'priceIn' | 'priceOut'>;

/** What a finished call cost, rounded up. */
export const costOf = (usage: Usage, { priceIn, priceOut }: Prices): number =>
  Math.ceil(usage.input_tokens * priceIn + usage.output_tokens * priceOut);

/** What a call may cost at most, set aside before it is made. The output is limited by
 *  max_tokens. The input is estimated high, at one token for every two bytes sent; if a text
 *  ever beats that, the real usage is what gets counted afterwards. */
export const worstCost = (call: ModelCall, config: Prices & Pick<Config, 'maxOutputTokens'>): number =>
  costOf({ input_tokens: Math.ceil(new TextEncoder().encode(call.body).length / 2), output_tokens: config.maxOutputTokens }, config);
