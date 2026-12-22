// The only code in the app that talks to a server. It is created only when a backend is
// configured at build time (VITE_RUMU_API); without one there is no object to call, so no
// request code path can run. It sends exactly two kinds of request and nothing else:
//
//   GET  {base}/v1/health      no body, no query, no user data: is the narrator there?
//   POST {base}/v1/narrative   the JSON text the user was shown on the consent screen
//
// No cookies, no referrer, no cache, no retries: one press of "agree" is one POST.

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
  ) {
    super(`narrator: ${code}`);
    this.name = 'NarratorError';
  }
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

export interface Narrator {
  /** The backend's origin ("https://api.example"), for saying where a request goes. */
  readonly origin: string;
  /** True when the backend answers its health check. Never throws. */
  health(signal?: AbortSignal): Promise<boolean>;
  /** Send the previewed request text as it is and return the unchecked reply. */
  write(requestJson: string, signal?: AbortSignal): Promise<NarratorReply>;
}

export const HEALTH_TIMEOUT_MS = 8_000;
/** The backend gives the model up to 120 s before it answers `upstream_failed`; wait a little longer
 *  than that, so its answer wins over our own timeout. */
export const WRITE_TIMEOUT_MS = 135_000;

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
  return {
    origin: new URL(base).origin,

    async health(signal) {
      try {
        const { response, body } = await timed(fetchFn, `${base}/v1/health`, { ...BARE, method: 'GET' }, HEALTH_TIMEOUT_MS, signal);
        const answer = body as { ok?: unknown; v?: unknown } | undefined;
        return response.ok && answer?.ok === true && answer.v === 1;
      } catch {
        return false;
      }
    },

    async write(requestJson, signal) {
      const { response, body } = await timed(
        fetchFn,
        `${base}/v1/narrative`,
        { ...BARE, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: requestJson },
        WRITE_TIMEOUT_MS,
        signal,
      );
      if (!response.ok) {
        const error = (body as { error?: { code?: unknown; retry_after_s?: unknown } } | undefined)?.error;
        if (!isServerCode(error?.code)) throw new NarratorError('unreadable');
        const retry = error.retry_after_s;
        throw new NarratorError(error.code, typeof retry === 'number' && retry > 0 ? Math.ceil(retry) : undefined);
      }
      const reply = body as { v?: unknown; narrative?: unknown; model?: unknown } | undefined;
      if (!reply || reply.v !== 1 || reply.narrative === undefined || reply.narrative === null) {
        throw new NarratorError('unreadable');
      }
      return { narrative: reply.narrative, model: typeof reply.model === 'string' ? reply.model : '' };
    },
  };
}
