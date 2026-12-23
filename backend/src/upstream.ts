// The call to the model provider: Anthropic's Messages API with structured output.
//
// The request and answer shapes were read from the type definitions of the provider's own
// package (@anthropic-ai/sdk 1.24.0, December 2026), not tried against the live service: see
// "Verify on the first deploy" in docs/BACKEND.md.
import type { Config, JobConfig } from './config.ts';
import { inputAtMost } from './cost.ts';
import { ApiError } from './errors.ts';
import { toProviderSchema } from './schema.ts';

/** Fixed, not a setting: this is where the key and the user's words go. */
export const MODEL_URL = 'https://api.anthropic.com/v1/messages';

/** What the model is asked, whoever asks it. */
export interface Question {
  system: string;
  content: string;
  /** A picture to look at, shown before the text. */
  image?: { type: string; data: string; tokensAtMost: number };
  /** JSON Schema of the answer. */
  schema: unknown;
}

export interface ModelCall {
  url: string;
  headers: Record<string, string>;
  body: string;
  /** What this call can use at most, for the ledger. */
  atMost: Usage;
}

/** The HTTP request that puts one question to the model. */
export function buildModelCall({ system, content, image, schema }: Question, { maxOutputTokens, effort }: Pick<JobConfig, 'maxOutputTokens' | 'effort'>, config: Pick<Config, 'model' | 'apiKey' | 'apiVersion'>): ModelCall {
  const picture = image && { type: 'image', source: { type: 'base64', media_type: image.type, data: image.data } };
  const body = JSON.stringify({
    model: config.model,
    max_tokens: maxOutputTokens,
    system,
    messages: [{ role: 'user', content: picture ? [picture, { type: 'text', text: content }] : content }],
    output_config: { format: { type: 'json_schema', schema: toProviderSchema(schema) }, ...(effort ? { effort } : {}) },
  });
  return {
    url: MODEL_URL,
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': config.apiVersion,
    },
    body,
    atMost: { input_tokens: inputAtMost(body, image), output_tokens: maxOutputTokens },
  };
}

export interface Usage {
  input_tokens: number;
  output_tokens: number;
}

export interface ModelResult {
  /** The model's JSON, or why there is none. */
  answer: { json: unknown; model: string } | ApiError;
  /** What the call used. 'nothing' when the provider refused it before writing; 'unknown' when
   *  it may have written something that never arrived, which has to be counted at its worst. */
  usage: Usage | 'nothing' | 'unknown';
}

/** A result with the HTTP status it came with; 0 when there was no answer at all. */
export type CallResult = ModelResult & { status: number };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.ceil(v) : 0);

const failed = (message: string, retryAfterS?: number): ApiError =>
  new ApiError('upstream_failed', message, retryAfterS === undefined ? {} : { retryAfterS });

/** Tokens of an answer. Cached input is counted as ordinary input (the Worker asks for no
 *  caching, so there should be none). An answer that does not say is 'unknown'. */
function readUsage(message: Json): Usage | 'unknown' {
  const u = message.usage;
  if (!isObject(u) || typeof u.input_tokens !== 'number' || typeof u.output_tokens !== 'number') return 'unknown';
  return {
    input_tokens: count(u.input_tokens) + count(u.cache_creation_input_tokens) + count(u.cache_read_input_tokens),
    output_tokens: count(u.output_tokens),
  };
}

/** Turns the provider's answer to a successful call into its JSON or a reason. */
export function readModelMessage(message: unknown): ModelResult {
  if (!isObject(message)) return { answer: failed('The model sent something unreadable.'), usage: 'unknown' };
  const usage = readUsage(message);
  if (message.stop_reason === 'refusal') return { answer: new ApiError('refused', 'The model declined to do this.'), usage };
  // Anything but a normal end (cut off at the token limit, schema not met) means the JSON is
  // incomplete or not in the agreed shape, even if it happens to parse.
  if (message.stop_reason !== 'end_turn') return { answer: failed('The model did not finish.'), usage };
  const blocks = Array.isArray(message.content) ? message.content.filter(isObject) : [];
  const text = blocks.filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string).join('');
  try {
    return { answer: { json: JSON.parse(text), model: typeof message.model === 'string' ? message.model : 'unknown' }, usage };
  } catch {
    return { answer: failed('The model sent something unreadable.'), usage };
  }
}

/** Calls the model once. Never throws and never retries: a retry could be paid for twice, and
 *  the person can press the button again. */
export async function callModel(call: ModelCall, timeoutMs: number, fetcher: typeof fetch): Promise<CallResult> {
  let status = 0;
  let response: Response;
  let message: unknown;
  try {
    response = await fetcher(call.url, {
      method: 'POST',
      headers: call.headers,
      body: call.body,
      // Following a redirect would send the chat to an address nobody chose.
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = response.status;
    if (response.ok) message = await response.json();
  } catch {
    // Timed out, cut off, or not JSON: the provider may have written (and charged for) it.
    return { answer: failed('The model could not be reached or took too long.'), usage: 'unknown', status };
  }
  if (response.ok) return { ...readModelMessage(message), status };
  // The error text is dropped unread: it can repeat parts of the request.
  await response.body?.cancel();
  const busy = response.status === 429 || response.status === 529 || response.status === 503;
  if (!busy) return { answer: failed('The model is not available.'), usage: 'nothing', status };
  const wait = Number(response.headers.get('retry-after'));
  return { answer: failed('The model is busy.', wait > 0 && wait <= 3600 ? Math.ceil(wait) : 60), usage: 'nothing', status };
}
