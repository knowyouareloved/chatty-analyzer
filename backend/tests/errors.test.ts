import { describe, expect, it } from 'vitest';
import { ApiError, STATUS } from '../src/errors.ts';

describe('ApiError', () => {
  it('has the seven codes of the contract, each with an error status', () => {
    expect(Object.keys(STATUS).sort()).toEqual([
      'bad_request', 'budget_exhausted', 'origin_not_allowed', 'rate_limited', 'refused', 'too_large', 'upstream_failed',
    ]);
    for (const status of Object.values(STATUS)) expect(status).toBeGreaterThanOrEqual(400);
  });

  it('writes retry_after_s only when there is one', () => {
    expect(new ApiError('refused', 'No.').body()).toEqual({ error: { code: 'refused', message: 'No.' } });
    expect(new ApiError('rate_limited', 'Wait.', { retryAfterS: 60 }).body()).toEqual({
      error: { code: 'rate_limited', message: 'Wait.', retry_after_s: 60 },
    });
  });

  it('says which allowance is used up, so that the app can word it', () => {
    expect(new ApiError('rate_limited', 'Wait.', { retryAfterS: 60, scope: 'day' }).body()).toEqual({
      error: { code: 'rate_limited', message: 'Wait.', retry_after_s: 60, scope: 'day' },
    });
  });

  it('can carry a closer HTTP status without changing the code', () => {
    const e = new ApiError('bad_request', 'No such route.', { status: 404 });
    expect([e.code, e.status]).toEqual(['bad_request', 404]);
  });
});
