import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/errors.ts';
import { validateRequest } from '../src/validate.ts';
import { sampleRequest } from './helpers/request.ts';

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

describe('validateRequest: the envelope', () => {
  it('accepts a valid request and returns it unchanged', () => {
    const body = sampleRequest();
    expect(validateRequest(body)).toBe(body);
  });

  it.each([null, 7, 'text', [], undefined])('refuses a body that is not an object: %j', (body) => {
    expect(refusal(body)).toBe('bad_request: The body must be an object.');
  });

  it.each(['v', 'lang', 'names', 'stats', 'excerpts'])('refuses a body without %s', (key) => {
    const body: Record<string, unknown> = { ...sampleRequest() };
    delete body[key];
    expect(refusal(body)).toBe(`bad_request: The body has no "${key}".`);
  });

  it('refuses an extra field without repeating its name', () => {
    expect(refusal({ ...sampleRequest(), 'my secret': 1 })).toBe('bad_request: The body has a field that is not part of the request.');
  });

  it('refuses another version, language or container type', () => {
    expect(refusal({ ...sampleRequest(), v: 2 })).toMatch(/v must be 1/);
    expect(refusal({ ...sampleRequest(), lang: 'fr' })).toMatch(/one of: en, es, ja/);
    expect(refusal({ ...sampleRequest(), stats: [] })).toMatch(/stats must be an object/);
    expect(refusal({ ...sampleRequest(), excerpts: {} })).toMatch(/excerpts must be a list/);
  });
});
