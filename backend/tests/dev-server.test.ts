import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startDevServer, type DevServer } from '../dev-server.mjs';
import type { Narrative } from '../src/contract.ts';
import { problems } from './helpers/claims.ts';
import { sampleRequest } from './helpers/request.ts';

let dev: DevServer;
beforeAll(async () => { dev = await startDevServer({ port: 0 }); });
beforeEach(() => dev.setMode('ok'));
afterAll(() => dev.close());

const post = (body: unknown, path = '/v1/narrative', headers: Record<string, string> = {}) =>
  fetch(dev.origin + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const answer = async (r: Response | Promise<Response>) => { const res = await r; return { status: res.status, body: (await res.json()) as any }; };

describe('dev server: routes', () => {
  it('says it is there', async () => {
    expect(await answer(fetch(`${dev.origin}/v1/health`))).toEqual({ status: 200, body: { ok: true, v: 1 } });
  });

  it('answers with a true narrative in the shape of the contract', async () => {
    const { status, body } = await answer(post(sampleRequest()));
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(['model', 'narrative', 'usage', 'v']);
    expect(problems(body.narrative as Narrative, sampleRequest())).toEqual([]);
    expect(body.usage).toEqual({ input_tokens: expect.any(Number), output_tokens: expect.any(Number) });
  });

  it('refuses what the Worker refuses', async () => {
    expect((await answer(post('{"v":1'))).body.error).toEqual({ code: 'bad_request', message: 'The body is not JSON.' });
    expect((await answer(post({ ...sampleRequest(), lang: 'fr' }))).status).toBe(400);
    expect((await answer(post('x'.repeat(200_000)))).body.error.code).toBe('too_large');
    expect((await answer(fetch(`${dev.origin}/v1/narrative`))).status).toBe(405);
    expect((await answer(fetch(`${dev.origin}/`))).status).toBe(404);
  });

  it('tells a fault through setMode', async () => {
    dev.setMode('wrong-number');
    const { body } = await answer(post(sampleRequest()));
    expect(problems(body.narrative as Narrative, sampleRequest())).toEqual(['summary[0] stat-wrong']);
  });
});

describe('dev server: origins', () => {
  it('answers the preflight and lets a local page read the answer', async () => {
    const origin = 'http://localhost:5173';
    const preflight = await fetch(`${dev.origin}/v1/narrative`, { method: 'OPTIONS', headers: { origin } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(origin);
    expect(preflight.headers.get('access-control-allow-headers')).toBe('content-type');
    expect((await post(sampleRequest(), undefined, { origin })).headers.get('access-control-allow-origin')).toBe(origin);
  });

  it('refuses a page elsewhere, or any but the one it was started for', async () => {
    const res = await post(sampleRequest(), undefined, { origin: 'https://elsewhere.example' });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect((await answer(res)).body.error.code).toBe('origin_not_allowed');

    const strict = await startDevServer({ allowOrigin: 'https://app.example' });
    const status = async (origin: string) => (await fetch(`${strict.origin}/v1/health`, { headers: { origin } })).status;
    expect([await status('https://app.example'), await status('http://localhost:5173')]).toEqual([200, 403]);
    await strict.close();
  });
});
