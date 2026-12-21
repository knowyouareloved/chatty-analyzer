import type { Settings } from '../../src/config.ts';

export const APP = 'https://app.example';

/** Settings of a backend that works. The prices are round numbers for arithmetic, not real. */
export const settings = (change: Settings = {}): Settings => ({
  ANTHROPIC_API_KEY: 'test-key',
  ALLOWED_ORIGINS: APP,
  PRICE_INPUT_USD_PER_MTOK: '2',
  PRICE_OUTPUT_USD_PER_MTOK: '10',
  ...change,
});
