// The only code in the app that talks to a server. It is created only when a backend is
// configured at build time (VITE_RUMU_API); without one there is no object to call, so no
// request code path can run. It sends exactly four kinds of request and nothing else:
//
//   GET  {base}/v1/health            no body, no query, no user data: what can be asked for?
//   POST {base}/v1/narrative         the JSON text the user was shown on the consent screen
//   POST {base}/v1/replies           the JSON text the reply preview shows
//   POST {base}/v1/read-screenshot   the picture the user was shown, as re-encoded on this device
//
// No cookies, no referrer, no cache, no retries: one press of "agree" is one POST.

/**
 * Who gets to read what is sent, as a number: 1 is the RUMU server and, through it, Anthropic.
 * Whoever changes that raises it, together with the privacy policy. Every agreement is kept with
 * it and with the server's address, and covers no other: the page before sending comes back.
 */
export const READERS = 1;
export const sentTo = ({ origin }: Pick<Narrator, 'origin'>): string => `${origin} #${READERS}`;

/** The backend's error codes (the section-2 contract), and the ones that arise on the device. */
export const SERVER_ERROR_CODES = [
  'bad_request',
  'too_large',
  'rate_limited',
  'budget_exhausted',
  'upstream_failed',
  'refused',
  'origin_not_allowed',
] as const;
export type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number];

export type NarratorErrorCode =
  | ServerErrorCode
  | 'network' // the request did not get an answer (offline, blocked, connection dropped)
  | 'timeout' // no answer in time
  | 'unreadable'; // an answer came, but it is not what the contract describes

export class NarratorError extends Error {
  constructor(
    readonly code: NarratorErrorCode,
    /** For `rate_limited` and `budget_exhausted`: when the backend says to try again. */
    readonly retryAfterS?: number,
    /** For `rate_limited`: too many in this hour, or this connection's share of the day is used. */
    readonly scope?: 'hour' | 'day',
  ) {
    super(`narrator: ${code}`);
    this.name = 'NarratorError';
  }
}

/** What a failure is remembered as: the code, and what the backend said about when and why. */
export interface NarratorFailure {
  code: NarratorErrorCode;
  retryAfterS?: number;
  scope?: 'hour' | 'day';
}
export function failureOf(error: NarratorError): NarratorFailure {
  return {
    code: error.code,
    ...(error.retryAfterS === undefined ? {} : { retryAfterS: error.retryAfterS }),
    ...(error.scope === undefined ? {} : { scope: error.scope }),
  };
}

/** Thrown when the caller's own signal stopped the request (the user pressed stop). */
export class NarratorStopped extends Error {
  constructor() {
    super('narrator: stopped');
    this.name = 'NarratorStopped';
  }
}

export interface NarratorReply {
  /** The model's output, NOT yet checked. Nothing of it may be shown before `checkNarrative`. */
  narrative: unknown;
  model: string;
}

export interface RepliesAnswer {
  /** The model's output, NOT yet checked. Nothing of it may be shown before `checkReplies`. */
  replies: unknown;
  model: string;
}

/** What the running backend can be asked for. The owner can switch each off. */
export interface Features {
  narrative: boolean;
  replies: boolean;
  screenshot: boolean;
}

export interface Narrator {
  /** The backend's origin ("https://api.example"), for saying where a request goes. */
  readonly origin: string;
  /** What the backend offers right now, or null when it does not answer. Never throws. */
  health(signal?: AbortSignal): Promise<Features | null>;
  /** Send the previewed request text as it is and return the unchecked reply. */
  write(requestJson: string, signal?: AbortSignal): Promise<NarratorReply>;
  /** The same for three replies. */
  replies(requestJson: string, signal?: AbortSignal): Promise<RepliesAnswer>;
  /** Send the previewed picture and return what was read in it, unchecked. */
  readScreenshot(requestJson: string, signal?: AbortSignal): Promise<{ reading: unknown }>;
}

export const HEALTH_TIMEOUT_MS = 8_000;
/** The backend gives the model up to 120 s before it answers `upstream_failed`; wait a little longer
 *  than that, so its answer wins over our own timeout. */
export const WRITE_TIMEOUT_MS = 135_000;
/** The same for the two short routes, which the backend cuts off after 60 s. */
export const SHORT_TIMEOUT_MS = 75_000;

/**
 * The configured backend as a base URL without a trailing slash, or null when none is
 * configured. Only http(s) URLs without credentials, query or fragment count: anything else
 * is a build mistake and is treated as "not configured" rather than guessed at.
 */
export function narratorBase(value: string | undefined | null): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  // A host name is letters, digits, dots and hyphens (or a bracketed IPv6 address). A "*"
  // would turn the page's content security policy into a wildcard.
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*|\[[0-9a-f:.]+\])$/i.test(url.hostname)) return null;
  return url.origin + url.pathname.replace(/\/+$/, '');
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** What every request has in common: nothing about the user rides along with it. */
const BARE: RequestInit = { mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error' };

function isServerCode(value: unknown): value is ServerErrorCode {
  return typeof value === 'string' && (SERVER_ERROR_CODES as readonly string[]).includes(value);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * One fetch with a time limit and the caller's stop signal. Both hold until the BODY has been
 * read, not only until the headers arrive: a server that answers 200 and then goes silent
 * would otherwise be waited for without end, and "stop" would do nothing.
 * Resolves with the response and its body as JSON (undefined when it is not JSON).
 */
async function timed(fetchFn: FetchLike, url: string, init: RequestInit, ms: number, outer?: AbortSignal): Promise<{ response: Response; body: unknown }> {
  if (outer?.aborted) throw new NarratorStopped();
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  const stop = () => controller.abort();
  outer?.addEventListener('abort', stop, { once: true });
  // The outcome of aborting, whether or not the fetch or the body stream notices it.
  const aborted = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });
  try {
    const response = await Promise.race([fetchFn(url, { ...init, signal: controller.signal }), aborted]);
    const body = await Promise.race([readJson(response), aborted]);
    if (controller.signal.aborted) throw new Error('aborted');
    return { response, body };
  } catch {
    if (outer?.aborted) throw new NarratorStopped();
    throw new NarratorError(timedOut ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', stop);
  }
}

export function createNarrator(base: string, fetchFn: FetchLike = (input, init) => fetch(input, init)): Narrator {
  /** One POST of a text the user has seen. Resolves with the answer's envelope, whose `key` is
   *  the model's part; everything that is not such an answer is an error with a code. */
  async function post(route: string, key: string, requestJson: string, ms: number, signal?: AbortSignal): Promise<{ part: unknown; model: string }> {
    const { response, body } = await timed(
      fetchFn,
      `${base}/v1/${route}`,
      { ...BARE, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: requestJson },
      ms,
      signal,
    );
    if (!response.ok) {
      const error = (body as { error?: { code?: unknown; retry_after_s?: unknown; scope?: unknown } } | undefined)?.error;
      if (!isServerCode(error?.code)) throw new NarratorError('unreadable');
      const retry = error.retry_after_s;
      const scope = error.scope === 'hour' || error.scope === 'day' ? error.scope : undefined;
      throw new NarratorError(error.code, typeof retry === 'number' && retry > 0 ? Math.ceil(retry) : undefined, scope);
    }
    const reply = body as Record<string, unknown> | undefined;
    const part = reply?.[key];
    if (!reply || reply.v !== 1 || part === undefined || part === null) throw new NarratorError('unreadable');
    return { part, model: typeof reply.model === 'string' ? reply.model : '' };
  }

  return {
    origin: new URL(base).origin,

    async health(signal) {
      try {
        const { response, body } = await timed(fetchFn, `${base}/v1/health`, { ...BARE, method: 'GET' }, HEALTH_TIMEOUT_MS, signal);
        const answer = body as { ok?: unknown; v?: unknown; features?: Partial<Record<keyof Features, unknown>> } | undefined;
        if (!response.ok || answer?.ok !== true || answer.v !== 1) return null;
        // A backend from before the reply helper lists no features: it writes reports and
        // nothing else, so it is never sent a request it cannot answer.
        const { narrative = true, replies = false, screenshot = false } = answer.features ?? {};
        return { narrative: narrative === true, replies: replies === true, screenshot: screenshot === true };
      } catch {
        return null;
      }
    },

    async write(requestJson, signal) {
      const { part, model } = await post('narrative', 'narrative', requestJson, WRITE_TIMEOUT_MS, signal);
      return { narrative: part, model };
    },

    async replies(requestJson, signal) {
      const { part, model } = await post('replies', 'replies', requestJson, SHORT_TIMEOUT_MS, signal);
      return { replies: part, model };
    },

    async readScreenshot(requestJson, signal) {
      const { part } = await post('read-screenshot', 'reading', requestJson, SHORT_TIMEOUT_MS, signal);
      return { reading: part };
    },
  };
}
