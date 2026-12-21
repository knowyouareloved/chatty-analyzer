import { ApiError } from '../../src/errors.ts';
import { validateRequest } from '../../src/validate.ts';

/** The refusal for a body, or 'accepted'. */
export function refusal(body: unknown): string {
  try {
    validateRequest(body);
    return 'accepted';
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return `${e.code}: ${e.message}`;
  }
}
