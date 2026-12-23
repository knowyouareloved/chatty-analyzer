import { execFile, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MODES, startDevServer, type DevServer } from '../dev-server.mjs';
import type { Narrative } from '../src/contract.ts';
import { problems } from './helpers/claims.ts';
import { EVERY_JOB, SAMPLES } from './helpers/jobs.ts';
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
    expect(await answer(fetch(`${dev.origin}/v1/health`))).toEqual({ status: 200, body: { ok: true, v: 1, features: { narrative: true, replies: true, screenshot: true } } });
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
    expect(preflight.headers.get('access-control-allow-headers')).toContain('content-type');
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

describe('dev server: every route', () => {
  it.each(EVERY_JOB)('%s: a good request is answered in the shape of the contract', async (_job, { path, key, body }) => {
    const got = await answer(post(body(), path));
    expect([got.status, Object.keys(got.body).sort()]).toEqual([200, ['v', key, 'model', 'usage'].sort()]);
  });

  it("a mode of one route leaves the others honest, so that a test can break one at a time", async () => {
    const honest = async (path: string, body: object, mode = 'ok') => (await answer(post(body, `${path}?mode=${mode}`))).body;
    const { narrative, replies, screenshot } = SAMPLES;
    expect(await honest(narrative.path, narrative.body(), 'too-similar')).toEqual(await honest(narrative.path, narrative.body()));
    expect(await honest(replies.path, replies.body(), 'wrong-number')).toEqual(await honest(replies.path, replies.body()));
    expect(await honest(screenshot.path, screenshot.body(), 'wrong-basis')).toEqual(await honest(screenshot.path, screenshot.body()));
  });

  it.each(EVERY_JOB)('%s: fails in every way the app must survive', async (_job, { path, body }) => {
    expect((await answer(post(body(), `${path}?mode=rate_limited`))).body.error).toMatchObject({ code: 'rate_limited', retry_after_s: 60 });
    await expect((await post(body(), `${path}?mode=malformed`)).json()).rejects.toThrow(SyntaxError);
    await expect(post(body(), `${path}?mode=drop`)).rejects.toThrow();
    // Headers arrive at once, the body never ends: only the client's own time limit helps.
    const stop = new AbortController();
    const stalled = await fetch(`${dev.origin}${path}?mode=stall-body`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body()), signal: stop.signal });
    expect(stalled.status).toBe(200);
    const reading = stalled.text().catch(() => 'given up');
    expect(await Promise.race([reading, new Promise((resolve) => setTimeout(() => resolve('still waiting'), 80))])).toBe('still waiting');
    stop.abort();
    expect(await reading).toBe('given up');
  });
});

describe('dev server: modes', () => {
  it.each([
    ['bad_request', 400], ['too_large', 413], ['rate_limited', 429], ['budget_exhausted', 503],
    ['upstream_failed', 502], ['refused', 422], ['origin_not_allowed', 403],
  ])('answers %s', async (code, status) => {
    const got = await answer(post(sampleRequest(), `/v1/narrative?mode=${code}`));
    expect([got.status, got.body.error.code]).toEqual([status, code]);
    expect(typeof got.body.error.retry_after_s).toBe(code === 'rate_limited' || code === 'budget_exhausted' ? 'number' : 'undefined');
  });

  it('takes the mode of one request from a header or the address, before setMode', async () => {
    dev.setMode('refused');
    expect((await post(sampleRequest(), '/v1/narrative?mode=ok')).status).toBe(200);
    expect((await post(sampleRequest(), undefined, { 'x-rumu-mode': 'ok' })).status).toBe(200);
    expect((await post(sampleRequest())).status).toBe(422);
  });

  it('malformed: a good status with half an answer', async () => {
    const res = await post(sampleRequest(), '/v1/narrative?mode=malformed');
    expect(res.status).toBe(200);
    await expect(res.json()).rejects.toThrow(SyntaxError);
  });

  it('slow: waits, then tells the truth; drop: never answers', async () => {
    const slow = await startDevServer({ mode: 'slow', slowMs: 60 });
    const t = performance.now();
    const res = await fetch(`${slow.origin}/v1/narrative`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sampleRequest()) });
    expect(performance.now() - t).toBeGreaterThan(50);
    expect(res.status).toBe(200);
    await slow.close();
    await expect(post(sampleRequest(), '/v1/narrative?mode=drop')).rejects.toThrow();
  });

  it('down: the health check fails as well', async () => {
    dev.setMode('down');
    expect((await fetch(`${dev.origin}/v1/health`)).status).toBe(503);
  });

  it('has every mode of its own in the documentation', () => {
    const docs = readFileSync(new URL('../../docs/BACKEND.md', import.meta.url), 'utf8');
    for (const mode of MODES) expect(docs, mode).toContain(`\`${mode}\``);
  });

  it('names the modes when it is asked for one it does not have', async () => {
    expect(() => dev.setMode('sarcastic')).toThrow(/no mode "sarcastic"/);
    expect((await answer(post(sampleRequest(), '/v1/narrative?mode=nope'))).body.error.message).toContain('wrong-number');
    expect(new Set(MODES).size).toBe(MODES.length);
  });
});

describe('the deploy guide', () => {
  it('asks for replies with a request that is taken as it stands', async () => {
    const docs = readFileSync(new URL('../../docs/BACKEND.md', import.meta.url), 'utf8');
    const body = /\/v1\/replies -d '(\{[\s\S]*?\n\s*\})'/.exec(docs)?.[1] ?? '';
    const got = await answer(post(body, '/v1/replies'));
    expect([got.status, got.body.replies.options.length]).toEqual([200, 3]);
  });
});

describe('dev server: command line', () => {
  const script = fileURLToPath(new URL('../dev-server.mjs', import.meta.url));

  it('starts in plain Node, without a build, and says where it is', async () => {
    const child = spawn(process.execPath, [script, '--port', '0', '--mode', 'refused']);
    try {
      const line = await new Promise<string>((resolve, reject) => {
        child.stdout.once('data', (d) => resolve(String(d)));
        child.once('exit', (code) => reject(new Error(`exited with ${code}`)));
      });
      const origin = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0];
      const res = await fetch(`${origin}/v1/narrative`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sampleRequest()) });
      expect(res.status).toBe(422);
    } finally {
      child.kill();
    }
  }, 20_000);

  it('refuses a mode it does not know', async () => {
    await expect(promisify(execFile)(process.execPath, [script, '--mode', 'nope'])).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Modes:') });
  }, 20_000);
});
