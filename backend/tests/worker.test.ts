import { describe, expect, it, vi } from 'vitest';
import { createWorker, type Deps, type Env } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { sampleRequest } from './helpers/request.ts';

const ANSWER = { v: 1 as const, narrative: { anything: true }, model: 'm', usage: { input_tokens: 1, output_tokens: 2 } };

interface Call { path?: string; method?: string; origin?: string | null; body?: unknown; env?: Env; narrate?: Deps['narrate'] }
async function call({ path = '/v1/narrative', method = 'POST', origin = APP, body, env = settings(), narrate = async () => ANSWER }: Call = {}) {
  const spy = vi.fn(narrate);
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  const init: RequestInit = { method, headers };
  if (method === 'POST') init.body = JSON.stringify(body ?? sampleRequest());
  const res = await createWorker({ narrate: spy }).fetch(new Request(`https://api.example${path}`, init), env);
  const text = await res.text();
  const json = (text ? JSON.parse(text) : null) as any;
  return { status: res.status, headers: res.headers, json, code: json?.error?.code as string | undefined, narrate: spy };
}

describe('routes', () => {
  it('says it is ready', async () => {
    const r = await call({ path: '/v1/health', method: 'GET', origin: null });
    expect([r.status, r.json]).toEqual([200, { ok: true, v: 1 }]);
  });

  it('hands a valid request to the narrator and its answer back', async () => {
    const r = await call();
    expect([r.status, r.json]).toEqual([200, ANSWER]);
    expect(r.narrate.mock.calls[0]?.[0]).toEqual(sampleRequest());
  });

  it.each([
    ['/v1/health', 'POST', 405], ['/v1/narrative', 'GET', 405], ['/v1/narrative', 'PUT', 405], ['/v1/narrative/', 'POST', 404], ['/', 'GET', 404],
  ])('%s %s is not a route', async (path, method, status) => {
    const r = await call({ path, method });
    expect([r.status, r.code]).toEqual([status, 'bad_request']);
    expect(r.narrate).not.toHaveBeenCalled();
  });

  it('refuses an invalid request before anything is spent on it', async () => {
    const r = await call({ body: { ...sampleRequest(), v: 2 } });
    expect([r.status, r.code]).toEqual([400, 'bad_request']);
    expect((await call({ body: { pad: 'x'.repeat(140_000) } })).code).toBe('too_large');
    expect(r.narrate).not.toHaveBeenCalled();
  });

  it('answers an unexpected failure without its details', async () => {
    const r = await call({ narrate: async () => { throw new Error('secret detail'); } });
    expect([r.status, r.code]).toEqual([500, 'upstream_failed']);
    expect(JSON.stringify(r.json)).not.toContain('secret');
  });

  it('may not be cached', async () => {
    expect((await call()).headers.get('cache-control')).toBe('no-store');
  });
});

describe('origins', () => {
  it('answers the preflight of the app', async () => {
    const r = await call({ method: 'OPTIONS' });
    expect(r.status).toBe(204);
    expect(Object.fromEntries(r.headers)).toMatchObject({
      'access-control-allow-origin': APP, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'Origin',
    });
  });

  it.each(['POST', 'GET', 'OPTIONS'])('refuses %s from another site, before reading anything', async (method) => {
    for (const origin of ['https://evil.example', 'http://app.example', 'https://app.example.evil.example', 'null']) {
      const r = await call({ method, origin, path: method === 'GET' ? '/v1/health' : '/v1/narrative' });
      expect([r.status, r.code]).toEqual([403, 'origin_not_allowed']);
      expect(r.headers.get('access-control-allow-origin')).toBeNull();
      expect(r.narrate).not.toHaveBeenCalled();
    }
  });

  it('refuses a narrative request that names no origin', async () => {
    expect((await call({ origin: null })).code).toBe('origin_not_allowed');
  });

  it('lets the app read refusals too, so that it can explain them', async () => {
    const r = await call({ body: {} });
    expect([r.status, r.headers.get('access-control-allow-origin')]).toEqual([400, APP]);
  });

  it('never allows credentials', async () => {
    for (const method of ['OPTIONS', 'POST']) expect((await call({ method })).headers.get('access-control-allow-credentials')).toBeNull();
  });
});

describe('a backend that cannot write', () => {
  it.each([
    ['switched off', { NARRATIVE: 'off' }, 503, 'upstream_failed'],
    ['without a key', { ANTHROPIC_API_KEY: '' }, 503, 'upstream_failed'],
    ['with a mistyped limit', { CLIENT_PER_HOUR: 'many' }, 503, 'upstream_failed'],
    ['without prices', { PRICE_INPUT_USD_PER_MTOK: '' }, 503, 'budget_exhausted'],
  ])('%s: says so in the health check and calls nobody', async (_name, change, status, code) => {
    const env = settings(change);
    const health = await call({ path: '/v1/health', method: 'GET', env });
    const post = await call({ env });
    expect([health.status, health.code, post.status, post.code]).toEqual([status, code, status, code]);
    expect(post.narrate).not.toHaveBeenCalled();
  });

  it('does not tell strangers which setting is missing', async () => {
    const r = await call({ path: '/v1/health', method: 'GET', origin: null, env: settings({ ANTHROPIC_API_KEY: '' }) });
    expect(JSON.stringify(r.json)).not.toMatch(/KEY|ANTHROPIC/);
  });

  it('with no origins at all, refuses every page', async () => {
    expect((await call({ env: settings({ ALLOWED_ORIGINS: '*' }) })).code).toBe('origin_not_allowed');
  });
});
