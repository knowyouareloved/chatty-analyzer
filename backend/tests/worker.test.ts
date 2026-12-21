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
