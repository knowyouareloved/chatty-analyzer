// Checks a request body before anything is spent on it. The narrative's check is written here;
// a reply request is checked by the core, which defines it. Every message names the field and never repeats what was in it.
import type { NarrativeRequest, ReplyRequest } from './contract.ts';
import { EXCERPT_WHYS, validateReplyRequest } from './core.ts';
import { ApiError } from './errors.ts';

export type Obj = Record<string, unknown>;

export const bad = (message: string): ApiError => new ApiError('bad_request', message);

const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** An object with exactly these keys. An extra key is refused, not ignored: the user agreed to
 *  send what the preview showed, so anything else in the body is a mistake worth stopping. */
export function exactObject(v: unknown, where: string, keys: readonly string[]): Obj {
  if (!isObject(v)) throw bad(`${where} must be an object.`);
  for (const key of keys) if (!Object.hasOwn(v, key)) throw bad(`${where} has no "${key}".`);
  if (Object.keys(v).length !== keys.length) throw bad(`${where} has a field that is not part of the request.`);
  return v;
}

export function oneOf<T extends string>(v: unknown, where: string, allowed: readonly T[]): T {
  if (!allowed.includes(v as T)) throw bad(`${where} must be one of: ${allowed.join(', ')}.`);
  return v as T;
}

function text(v: unknown, where: string, max: number, min = 0): string {
  if (typeof v !== 'string') throw bad(`${where} must be text.`);
  if (v.length < min) throw bad(`${where} is empty.`);
  if (v.length > max) throw new ApiError('too_large', `${where} is longer than ${max} characters.`);
  return v;
}

const LANGS = ['en', 'es', 'ja'] as const;
const SENDERS = ['you', 'them'] as const;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/** The largest request the Worker takes. All of these are upper bounds against abuse; what the
 *  app really sends is decided (and shown to the user) by the core. */
export const LIMITS = {
  bodyBytes: 128 * 1024,
  /** A reply request; the core keeps its largest one under this. */
  replyBytes: 32 * 1024,
  nameChars: 100,
  excerpts: 200,
  excerptIdChars: 64,
  excerptChars: 4000,
  statsDepth: 8,
  statsValues: 20_000,
  statsKeyChars: 200,
  statsTextChars: 1000,
} as const;

function checkExcerpts(list: unknown): void {
  if (!Array.isArray(list)) throw bad('excerpts must be a list.');
  if (list.length > LIMITS.excerpts) throw new ApiError('too_large', `There are more than ${LIMITS.excerpts} excerpts.`);
  const ids = new Set<string>();
  list.forEach((item: unknown, i) => {
    const where = `excerpts[${i}]`;
    const e = exactObject(item, where, ['id', 'iso', 'sender', 'text', 'why']);
    const id = text(e.id, `${where}.id`, LIMITS.excerptIdChars, 1);
    // A quote names its excerpt by id, so two excerpts with one id could not be told apart.
    if (ids.has(id)) throw bad(`${where}.id is used twice.`);
    ids.add(id);
    if (typeof e.iso !== 'string' || !ISO.test(e.iso)) throw bad(`${where}.iso must look like 2025-01-31T09:30:00.`);
    oneOf(e.sender, `${where}.sender`, SENDERS);
    text(e.text, `${where}.text`, LIMITS.excerptChars, 1);
    oneOf(e.why, `${where}.why`, EXCERPT_WHYS);
  });
}

/** The stats are checked for what they are made of, not key by key: which keys are sent is the
 *  core's decision, and the narrative is compared with them on the device. Plain finite JSON,
 *  not too deep, not too many values. Walks a list instead of recursing, so depth is safe. */
function checkStats(stats: unknown): void {
  if (!isObject(stats)) throw bad('stats must be an object.');
  const todo: [value: unknown, depth: number][] = [[stats, 1]];
  let seen = 0;
  for (let item = todo.pop(); item; item = todo.pop()) {
    const [value, depth] = item;
    if (++seen > LIMITS.statsValues) throw new ApiError('too_large', 'stats has too many values.');
    if (typeof value === 'string') text(value, 'A text in stats', LIMITS.statsTextChars);
    if (typeof value !== 'object' || value === null) continue;
    if (depth > LIMITS.statsDepth) throw bad('stats is nested too deeply.');
    for (const [key, inner] of Object.entries(value)) {
      text(key, 'A key in stats', LIMITS.statsKeyChars);
      todo.push([inner, depth + 1]);
    }
  }
}

/** Returns the body as a NarrativeRequest, or throws an ApiError the client may read. */
export function validateRequest(body: unknown): NarrativeRequest {
  const o = exactObject(body, 'The body', ['v', 'lang', 'names', 'stats', 'excerpts']);
  if (o.v !== 1) throw bad('v must be 1.');
  oneOf(o.lang, 'lang', LANGS);
  const names = exactObject(o.names, 'names', ['you', 'them']);
  text(names.you, 'names.you', LIMITS.nameChars, 1);
  text(names.them, 'names.them', LIMITS.nameChars, 1);
  checkStats(o.stats);
  checkExcerpts(o.excerpts);
  return body as NarrativeRequest;
}

/** Returns the body as a ReplyRequest, or throws an ApiError the client may read. */
export function checkReplyRequest(body: unknown): ReplyRequest {
  const check = validateReplyRequest(body);
  if (check.ok) return check.request;
  // `where` is the place in the request, never what was found there.
  throw new ApiError(check.tooLong ? 'too_large' : 'bad_request', `${check.where} ${check.tooLong ? 'is too long' : 'is not as agreed'}.`);
}
