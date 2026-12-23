import { describe, expect, it, vi } from 'vitest';
import type { Settings } from '../src/config.ts';
import type { JobName } from '../src/endpoints.ts';
import type { LogLine } from '../src/log.ts';
import { createWorker } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { EVERY_JOB, SAMPLES } from './helpers/jobs.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { sampleRequest } from './helpers/request.ts';

interface Call { job?: JobName; path?: string; method?: string; origin?: string | null; body?: unknown; env?: Settings; ledger?: boolean; model?: () => Promise<Response> }
async function call({ job = 'narrative', path = SAMPLES[job].path, method = 'POST', origin = APP, body, env = settings(), ledger = true, model = async () => Response.json(SAMPLES[job].message()) }: Call = {}) {
  const fetcher = vi.fn(model);
  const log: LogLine[] = [];
  let clock = 1000;
  const worker = createWorker({ fetcher: fetcher as unknown as typeof fetch, log: (line) => log.push(line), now: () => (clock += 5) });
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  const init: RequestInit = { method, headers };
  if (method === 'POST') init.body = JSON.stringify(body ?? SAMPLES[job].body());
  const res = await worker.fetch(new Request(`https://api.example${path}`, init), { ...env, ...(ledger ? { LEDGER: fakeLedger().namespace } : {}) });
  const text = await res.text();
  const json = (text ? JSON.parse(text) : null) as any;
  return { status: res.status, headers: res.headers, json, code: json?.error?.code as string | undefined, model: fetcher, log };
}

describe('routes', () => {
  it('says it is ready', async () => {
    const r = await call({ path: '/v1/health', method: 'GET', origin: null });
    expect([r.status, r.json]).toEqual([200, { ok: true, v: 1, features: { narrative: true, replies: true, screenshot: true } }]);
  });

  it.each(EVERY_JOB)('%s: answers a valid request in the shape of the contract', async (job, { key, written }) => {
    const r = await call({ job });
    expect([r.status, r.json]).toEqual([200, { v: 1, [key]: written(), model: 'the-model', usage: { input_tokens: 3000, output_tokens: 2000 } }]);
    expect(r.model).toHaveBeenCalledTimes(1);
  });

  it.each(EVERY_JOB)("%s: takes no other route's request", async (job, { path }) => {
    for (const [other, { body }] of EVERY_JOB) {
      if (other !== job) expect((await call({ path, body: body() })).code, other).toMatch(/^(bad_request|too_large)$/);
    }
  });

  it('passes what the model wrote on unchecked, and says so nowhere: the device checks it', async () => {
    const odd = { anything: ['the model', 'likes'] };
    for (const job of ['narrative', 'replies'] as const) {
      const r = await call({ job, model: async () => Response.json(modelMessage({ content: [{ type: 'text', text: JSON.stringify(odd) }] })) });
      expect([r.status, r.json[SAMPLES[job].key]]).toEqual([200, odd]);
    }
  });

  it('but not a reading of a screenshot that is not a list of messages', async () => {
    const r = await call({ job: 'screenshot', model: async () => Response.json(modelMessage({ content: [{ type: 'text', text: '{"anything":1}' }] })) });
    expect([r.status, r.code]).toEqual([502, 'upstream_failed']);
    // It was written, so it is paid for.
    expect(r.log).toMatchObject([{ route: 'screenshot', code: 'upstream_failed', cost_micro_usd: 26_000 }]);
  });

  it.each([
    ['/v1/health', 'POST', 405], ['/v1/narrative', 'GET', 405], ['/v1/narrative', 'PUT', 405], ['/v1/narrative/', 'POST', 404], ['/', 'GET', 404],
    ['/v1/replies', 'GET', 405], ['/v1/read-screenshot', 'GET', 405], ['/v1/screenshot', 'POST', 404],
  ])('%s %s is not a route', async (path, method, status) => {
    const r = await call({ path, method });
    expect([r.status, r.code]).toEqual([status, 'bad_request']);
    expect(r.model).not.toHaveBeenCalled();
  });

  it('refuses an invalid request before anything is spent on it', async () => {
    const r = await call({ body: { ...sampleRequest(), v: 2 } });
    expect([r.status, r.code]).toEqual([400, 'bad_request']);
    expect((await call({ body: { pad: 'x'.repeat(140_000) } })).code).toBe('too_large');
    expect(r.model).not.toHaveBeenCalled();
  });

  it('answers an unexpected failure without its details', async () => {
    const lone = '\ud800'; // encodeURIComponent and friends throw on this; ours must not leak
    const r = await call({ model: () => { throw new Error('secret detail'); }, body: sampleRequest({ names: { you: lone, them: 'x' } }) });
    expect(r.code).toBe('upstream_failed');
    expect(JSON.stringify([r.json, r.log])).not.toContain('secret');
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
      expect(r.model).not.toHaveBeenCalled();
    }
  });

  it.each(EVERY_JOB)('%s: refuses a request that names no origin', async (job) => {
    expect((await call({ job, origin: null })).code).toBe('origin_not_allowed');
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
  it('without its ledger binding, is not ready', async () => {
    expect((await call({ path: '/v1/health', method: 'GET', ledger: false })).status).toBe(503);
  });

  it.each([
    ['switched off', { NARRATIVE: 'off', REPLIES: 'off', SCREENSHOT: 'off' }, 503, 'upstream_failed'],
    ['without a key', { ANTHROPIC_API_KEY: '' }, 503, 'upstream_failed'],
    ['with a mistyped limit', { NARRATIVE_PER_HOUR: 'many' }, 503, 'upstream_failed'],
    ['without prices', { PRICE_INPUT_USD_PER_MTOK: '' }, 503, 'budget_exhausted'],
  ])('%s: says so in the health check and calls nobody', async (_name, change, status, code) => {
    const env = settings(change);
    const health = await call({ path: '/v1/health', method: 'GET', env });
    const post = await call({ env });
    expect([health.status, health.code, post.status, post.code]).toEqual([status, code, status, code]);
    expect(post.model).not.toHaveBeenCalled();
  });

  it.each(EVERY_JOB)('with only %s switched off: refuses that, says so in the health check, and does the rest', async (job) => {
    const env = settings({ [job.toUpperCase()]: 'off' });
    const health = await call({ path: '/v1/health', method: 'GET', env });
    expect(health.json).toEqual({ ok: true, v: 1, features: { narrative: true, replies: true, screenshot: true, [job]: false } });
    for (const [each] of EVERY_JOB) {
      const r = await call({ job: each, env });
      expect([each, r.status, r.model.mock.calls.length]).toEqual(each === job ? [each, 503, 0] : [each, 200, 1]);
    }
  });

  it('does not offer what the money settings cannot pay for, and tells the owner which one', async () => {
    const env = settings({ PRICE_OUTPUT_USD_PER_MTOK: '75' });
    const health = await call({ path: '/v1/health', method: 'GET', env });
    expect(health.json.features).toEqual({ narrative: false, replies: true, screenshot: true });
    expect(health.log[0]?.settings).toEqual(['CLIENT_DAILY_USD']);
    const refused = await call({ env });
    expect([refused.status, refused.code, refused.log[0]?.settings]).toEqual([503, 'budget_exhausted', ['CLIENT_DAILY_USD']]);
    expect((await call({ job: 'replies', env })).status).toBe(200);
    expect((await call({ path: '/v1/health', method: 'GET', env: settings({ DAILY_BUDGET_USD: '0' }) })).code).toBe('budget_exhausted');
  });

  it('does not tell strangers which setting is missing', async () => {
    const r = await call({ path: '/v1/health', method: 'GET', origin: null, env: settings({ ANTHROPIC_API_KEY: '' }) });
    expect(JSON.stringify(r.json)).not.toMatch(/KEY|ANTHROPIC/);
  });

  it('tells the owner which setting is missing, in the log, by the name of the variable', async () => {
    const env = settings({ ANTHROPIC_API_KEY: '', NARRATIVE_PER_HOUR: 'many', PRICE_OUTPUT_USD_PER_MTOK: 'cheap' });
    const r = await call({ path: '/v1/health', method: 'GET', env });
    expect(r.log).toEqual([{ route: 'health', status: 503, code: 'upstream_failed', duration_ms: 5, settings: ['ANTHROPIC_API_KEY', 'NARRATIVE_PER_HOUR', 'PRICE_OUTPUT_USD_PER_MTOK'] }]);
    expect((await call({ path: '/v1/health', method: 'GET', ledger: false })).log[0]?.settings).toEqual(['LEDGER']);
    // The value of a setting is never part of it, only the name.
    expect(JSON.stringify(r.log)).not.toMatch(/many|cheap/);
    expect((await call()).log[0]).not.toHaveProperty('settings');
  });

  it('with no origins at all, refuses every page', async () => {
    expect((await call({ env: settings({ ALLOWED_ORIGINS: '*' }) })).code).toBe('origin_not_allowed');
  });
});

describe('the log', () => {
  it('has one line of numbers and fixed words per request', async () => {
    expect((await call()).log).toEqual([{
      route: 'narrative', status: 200, code: 'ok', duration_ms: 5, bytes_in: JSON.stringify(sampleRequest()).length, excerpts: 2,
      upstream_status: 200, cost_micro_usd: 26_000, input_tokens: 3000, output_tokens: 2000,
    }]);
    expect((await call({ job: 'replies' })).log).toEqual([{
      route: 'replies', status: 200, code: 'ok', duration_ms: 5, bytes_in: new TextEncoder().encode(JSON.stringify(SAMPLES.replies.body())).length,
      upstream_status: 200, cost_micro_usd: 26_000, input_tokens: 3000, output_tokens: 2000,
    }]);
    expect((await call({ job: 'screenshot' })).log).toMatchObject([{ route: 'screenshot', image_bytes: expect.any(Number), image_pixels: 723 * 1568 }]);
    expect((await call({ path: '/v1/health', method: 'GET' })).log).toEqual([{ route: 'health', status: 200, code: 'ok', duration_ms: 5 }]);
  });

  it('records refusals by code, and an unknown address only as "other"', async () => {
    expect((await call({ body: {} })).log).toMatchObject([{ route: 'narrative', status: 400, code: 'bad_request' }]);
    expect((await call({ path: '/maya-ortiz' })).log).toEqual([{ route: 'other', status: 404, code: 'bad_request', duration_ms: 5 }]);
  });

  it('says nothing about preflights', async () => {
    expect((await call({ method: 'OPTIONS' })).log).toEqual([]);
  });
});

describe('a person who leaves early', () => {
  it('the work is handed to the runtime, and a failure in it is not left unhandled', async () => {
    const kept: Promise<unknown>[] = [];
    const worker = createWorker({ fetcher: (async () => { throw new Error('gone'); }) as unknown as typeof fetch, log: () => undefined, now: Date.now });
    const request = new Request('https://api.example/v1/narrative', { method: 'POST', headers: { origin: APP, 'content-type': 'application/json' }, body: JSON.stringify(sampleRequest()) });
    const res = await worker.fetch(request, { ...settings(), LEDGER: fakeLedger().namespace }, { waitUntil: (p) => { kept.push(p); } });
    expect(res.status).toBe(502);
    expect(kept).toHaveLength(1);
    await expect(kept[0]).resolves.toBeUndefined();
  });
});
