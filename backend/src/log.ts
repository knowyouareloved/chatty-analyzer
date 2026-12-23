// The only thing the Worker writes to its log: one line per request made of fixed words and
// numbers. The type has no place for text from outside, and nothing else may call console.
import type { JobName } from './endpoints.ts';
import type { ErrorCode } from './errors.ts';

export interface LogLine {
  route: JobName | 'health' | 'other';
  status: number;
  code: ErrorCode | 'ok';
  duration_ms: number;
  bytes_in?: number;
  excerpts?: number;
  image_bytes?: number;
  image_pixels?: number;
  /** The model said that no reply should be suggested. Not why: that is about a person. */
  stopped?: true;
  input_tokens?: number;
  output_tokens?: number;
  /** The provider's HTTP status, 0 when there was no answer. */
  upstream_status?: number;
  cost_micro_usd?: number;
  /** Names of the Worker's own variables that are missing or not usable, when that is why it
   *  cannot write. Names from config.ts only, never a value: this is how the owner learns
   *  which setting to fix, since the answer to the caller does not say. */
  settings?: string[];
  /** Which of our own steps failed, when one did unexpectedly. */
  fault?: 'ledger' | 'settle' | 'unexpected';
}

export type Log = (line: LogLine) => void;

/** One line of JSON, so that the log can be filtered by field. */
export const consoleLog: Log = (line) => console.log(JSON.stringify(line));
