// The owner's settings, read from the Worker's variables and secrets. A wrong or missing value
// is reported by the NAME of its variable and closes the door it guards; nothing is guessed.
import { parseOrigins } from './cors.ts';
import { JOBS, type JobName } from './endpoints.ts';

/** What can be set for each job, after its name: NARRATIVE_PER_HOUR and so on. */
type JobLimit = 'MAX_OUTPUT_TOKENS' | 'TIMEOUT_MS' | 'PER_HOUR' | 'PER_DAY' | 'EFFORT';
/** How much the model may think before it writes, which is paid for like writing. Empty leaves
 *  it to the model. The words are the provider's. */
export const EFFORTS = ['', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
/** NARRATIVE itself is "on" or "off": a job is switched off without a new deploy of the app. */
type JobSettings = { [K in Uppercase<JobName> | `${Uppercase<JobName>}_${JobLimit}`]?: string };

/** Variables (wrangler.toml, all text) and secrets, as Cloudflare hands them over. */
export interface Settings extends JobSettings {
  /** Secret. The model provider's key. */
  ANTHROPIC_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  MODEL?: string;
  MODEL_API_VERSION?: string;
  /** US dollars per million tokens, from the provider's price list. No default on purpose. */
  PRICE_INPUT_USD_PER_MTOK?: string;
  PRICE_OUTPUT_USD_PER_MTOK?: string;
  /** All jobs and all users together. */
  DAILY_BUDGET_USD?: string;
  /** The most of it that one client may take. */
  CLIENT_DAILY_USD?: string;
}

export interface JobConfig {
  enabled: boolean;
  maxOutputTokens: number;
  timeoutMs: number;
  effort: (typeof EFFORTS)[number];
  /** How often one client may ask. */
  perHour: number;
  perDay: number;
  /** The money setting that is too small for even one such call, or null. Without this the
   *  job would look available and refuse everybody. */
  tooSmall: 'DAILY_BUDGET_USD' | 'CLIENT_DAILY_USD' | null;
}

export interface Config {
  jobs: Readonly<Record<JobName, JobConfig>>;
  origins: readonly string[];
  apiKey: string;
  model: string;
  apiVersion: string;
  /** Dollars per million tokens, which is the same number as millionths of a dollar per token. */
  priceIn: number;
  priceOut: number;
  /** Millionths of a dollar per UTC day. */
  budgetMicroUsd: number;
  clientBudgetMicroUsd: number;
  /** Names of settings without which nothing can be asked. */
  missing: string[];
  /** Names of money settings that are missing or not a number: spending is then not allowed. */
  unpriced: string[];
}

export const DEFAULTS = {
  MODEL: 'claude-sonnet-5-6',
  MODEL_API_VERSION: '2026-10-21',
  DAILY_BUDGET_USD: '1',
  CLIENT_DAILY_USD: '0.40',
  NARRATIVE: 'on',
  NARRATIVE_MAX_OUTPUT_TOKENS: '12000',
  NARRATIVE_TIMEOUT_MS: '120000',
  NARRATIVE_EFFORT: '',
  NARRATIVE_PER_HOUR: '5',
  NARRATIVE_PER_DAY: '15',
  REPLIES: 'on',
  REPLIES_MAX_OUTPUT_TOKENS: '4000',
  REPLIES_TIMEOUT_MS: '60000',
  REPLIES_EFFORT: '',
  REPLIES_PER_HOUR: '40',
  REPLIES_PER_DAY: '80',
  SCREENSHOT: 'on',
  SCREENSHOT_MAX_OUTPUT_TOKENS: '4000',
  SCREENSHOT_TIMEOUT_MS: '60000',
  SCREENSHOT_EFFORT: '',
  SCREENSHOT_PER_HOUR: '15',
  SCREENSHOT_PER_DAY: '30',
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

  const microUsd = (name: keyof Settings) => Math.round(number(name, 0, unpriced) * 1_000_000);

  const origins = parseOrigins(env.ALLOWED_ORIGINS);
  const apiKey = value('ANTHROPIC_API_KEY');
  if (origins.length === 0) missing.push('ALLOWED_ORIGINS');
  if (!apiKey) missing.push('ANTHROPIC_API_KEY');
  // A price of zero would switch the daily cap off without saying so.
  const priceIn = number('PRICE_INPUT_USD_PER_MTOK', 0.000001, unpriced);
  const priceOut = number('PRICE_OUTPUT_USD_PER_MTOK', 0.000001, unpriced);
  const budgetMicroUsd = microUsd('DAILY_BUDGET_USD');
  const clientBudgetMicroUsd = microUsd('CLIENT_DAILY_USD');
  const job = (name: JobName): JobConfig => {
    const NAME = name.toUpperCase() as Uppercase<JobName>;
    const effort = EFFORTS.find((word) => word === value(`${NAME}_EFFORT`));
    if (effort === undefined) missing.push(`${NAME}_EFFORT`);
    const limit = (what: Exclude<JobLimit, 'EFFORT'>, min: number) => Math.floor(number(`${NAME}_${what}`, min, missing));
    const maxOutputTokens = limit('MAX_OUTPUT_TOKENS', 1);
    const longest = maxOutputTokens * priceOut;
    return {
      // Only "on" is on: a mistyped "of" must not leave a job running that was meant to stop.
      enabled: value(NAME).toLowerCase() === 'on',
      maxOutputTokens,
      timeoutMs: limit('TIMEOUT_MS', 1),
      effort: effort ?? '',
      perHour: limit('PER_HOUR', 0),
      perDay: limit('PER_DAY', 0),
      tooSmall: longest > budgetMicroUsd ? 'DAILY_BUDGET_USD' : longest > clientBudgetMicroUsd ? 'CLIENT_DAILY_USD' : null,
    };
  };
  return {
    jobs: Object.fromEntries(JOBS.map((name) => [name, job(name)])) as Record<JobName, JobConfig>,
    origins,
    apiKey,
    model: value('MODEL'),
    apiVersion: value('MODEL_API_VERSION'),
    priceIn,
    priceOut,
    budgetMicroUsd,
    clientBudgetMicroUsd,
    missing,
    unpriced,
  };
}
