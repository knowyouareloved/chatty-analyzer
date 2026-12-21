// The owner's settings, read from the Worker's variables and secrets. A wrong or missing value
// is reported by the NAME of its variable and closes the door it guards; nothing is guessed.
import { parseOrigins } from './cors.ts';

/** Variables (wrangler.toml, all text) and secrets, as Cloudflare hands them over. */
export interface Settings {
  /** Secret. The model provider's key. */
  ANTHROPIC_API_KEY?: string;
  /** "off" switches the narrative off without a new deploy of the app. */
  NARRATIVE?: string;
  ALLOWED_ORIGINS?: string;
  MODEL?: string;
  MODEL_API_VERSION?: string;
  MAX_OUTPUT_TOKENS?: string;
  UPSTREAM_TIMEOUT_MS?: string;
  /** US dollars per million tokens, from the provider's price list. No default on purpose. */
  PRICE_INPUT_USD_PER_MTOK?: string;
  PRICE_OUTPUT_USD_PER_MTOK?: string;
  DAILY_BUDGET_USD?: string;
  CLIENT_PER_HOUR?: string;
  CLIENT_PER_DAY?: string;
}

export interface Config {
  enabled: boolean;
  origins: readonly string[];
  apiKey: string;
  model: string;
  apiVersion: string;
  maxOutputTokens: number;
  timeoutMs: number;
  /** Dollars per million tokens, which is the same number as millionths of a dollar per token. */
  priceIn: number;
  priceOut: number;
  /** Millionths of a dollar per UTC day. */
  budgetMicroUsd: number;
  perHour: number;
  perDay: number;
  /** Names of settings without which no narrative can be written. */
  missing: string[];
  /** Names of money settings that are missing or not a number: spending is then not allowed. */
  unpriced: string[];
}

export const DEFAULTS = {
  MODEL: 'claude-sonnet-5-6',
  MODEL_API_VERSION: '2026-10-21',
  MAX_OUTPUT_TOKENS: '12000',
  UPSTREAM_TIMEOUT_MS: '120000',
  DAILY_BUDGET_USD: '1',
  CLIENT_PER_HOUR: '5',
  CLIENT_PER_DAY: '15',
} as const satisfies Settings;

export function readConfig(env: Settings): Config {
  const missing: string[] = [];
  const unpriced: string[] = [];
  const value = (name: keyof Settings): string => (env[name] ?? '').trim() || ((DEFAULTS as Settings)[name] ?? '');
  const number = (name: keyof Settings, min: number, problems: string[]): number => {
    const text = value(name);
    const n = /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
    if (n >= min) return n;
    problems.push(name);
    return 0;
  };

  const origins = parseOrigins(env.ALLOWED_ORIGINS);
  const apiKey = value('ANTHROPIC_API_KEY');
  if (origins.length === 0) missing.push('ALLOWED_ORIGINS');
  if (!apiKey) missing.push('ANTHROPIC_API_KEY');
  return {
    enabled: value('NARRATIVE').toLowerCase() !== 'off',
    origins,
    apiKey,
    model: value('MODEL'),
    apiVersion: value('MODEL_API_VERSION'),
    maxOutputTokens: Math.floor(number('MAX_OUTPUT_TOKENS', 1, missing)),
    timeoutMs: number('UPSTREAM_TIMEOUT_MS', 1, missing),
    // A price of zero would switch the daily cap off without saying so.
    priceIn: number('PRICE_INPUT_USD_PER_MTOK', 0.000001, unpriced),
    priceOut: number('PRICE_OUTPUT_USD_PER_MTOK', 0.000001, unpriced),
    budgetMicroUsd: Math.floor(number('DAILY_BUDGET_USD', 0, unpriced) * 1_000_000),
    perHour: Math.floor(number('CLIENT_PER_HOUR', 0, missing)),
    perDay: Math.floor(number('CLIENT_PER_DAY', 0, missing)),
    missing,
    unpriced,
  };
}
