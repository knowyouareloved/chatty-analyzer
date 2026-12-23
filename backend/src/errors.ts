// The error half of the HTTP contract: every refusal has a code the app can act on.

export type ErrorCode =
  | 'bad_request'
  | 'too_large'
  | 'rate_limited'
  | 'budget_exhausted'
  | 'upstream_failed'
  | 'refused'
  | 'origin_not_allowed';

/** The usual HTTP status of each code. A few answers use a closer one (404, 405, 415). */
export const STATUS: Readonly<Record<ErrorCode, number>> = {
  bad_request: 400,
  origin_not_allowed: 403,
  too_large: 413,
  refused: 422,
  rate_limited: 429,
  upstream_failed: 502,
  budget_exhausted: 503,
};

/** Which allowance of this client is used up: too many in a short time, or all of today's. */
export type Scope = 'hour' | 'day';

export interface ErrorBody {
  error: { code: ErrorCode; message: string; retry_after_s?: number; scope?: Scope };
}

/** A refusal on its way to the client. Messages are written by us and never contain text from
 *  the request or from the model: they may be logged by whoever receives them. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly retryAfterS: number | undefined;
  /** Only with 'rate_limited'. */
  readonly scope: Scope | undefined;

  constructor(code: ErrorCode, message: string, opts: { status?: number; retryAfterS?: number; scope?: Scope } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts.status ?? STATUS[code];
    this.retryAfterS = opts.retryAfterS;
    this.scope = opts.scope;
  }

  body(): ErrorBody {
    const error: ErrorBody['error'] = { code: this.code, message: this.message };
    if (this.retryAfterS !== undefined) error.retry_after_s = this.retryAfterS;
    if (this.scope !== undefined) error.scope = this.scope;
    return { error };
  }
}
