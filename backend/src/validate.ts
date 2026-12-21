// Checks a request body before anything is spent on it. Hand-written so that the rules can be
// read in one place. Every message names the field and never repeats what was in it.
import type { NarrativeRequest } from './contract.ts';
import { ApiError } from './errors.ts';

type Obj = Record<string, unknown>;

const bad = (message: string): ApiError => new ApiError('bad_request', message);

const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** An object with exactly these keys. An extra key is refused, not ignored: the user agreed to
 *  send what the preview showed, so anything else in the body is a mistake worth stopping. */
function exactObject(v: unknown, where: string, keys: readonly string[]): Obj {
  if (!isObject(v)) throw bad(`${where} must be an object.`);
  for (const key of keys) if (!Object.hasOwn(v, key)) throw bad(`${where} has no "${key}".`);
  if (Object.keys(v).length !== keys.length) throw bad(`${where} has a field that is not part of the request.`);
  return v;
}

function oneOf<T extends string>(v: unknown, where: string, allowed: readonly T[]): T {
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
const REASONS = ['safety', 'pivot', 'long', 'recent'] as const;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/** The largest request the Worker takes. All of these are upper bounds against abuse; what the
 *  app really sends is decided (and shown to the user) by the core. */
export const LIMITS = {
  nameChars: 100,
  excerpts: 200,
  excerptIdChars: 64,
  excerptChars: 4000,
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
    oneOf(e.why, `${where}.why`, REASONS);
  });
}

/** Returns the body as a NarrativeRequest, or throws an ApiError the client may read. */
export function validateRequest(body: unknown): NarrativeRequest {
  const o = exactObject(body, 'The body', ['v', 'lang', 'names', 'stats', 'excerpts']);
  if (o.v !== 1) throw bad('v must be 1.');
  oneOf(o.lang, 'lang', LANGS);
  const names = exactObject(o.names, 'names', ['you', 'them']);
  text(names.you, 'names.you', LIMITS.nameChars, 1);
  text(names.them, 'names.them', LIMITS.nameChars, 1);
  if (!isObject(o.stats)) throw bad('stats must be an object.');
  checkExcerpts(o.excerpts);
  return body as NarrativeRequest;
}
