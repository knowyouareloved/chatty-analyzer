import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CASES } from '../src/chats';
import { fakeAnswer } from '../src/fake';
import { httpNarrator } from '../src/http';
import { requestFor } from '../src/requests';
import { runEval } from '../src/run';

// A stand-in for the backend with the contract's route and answers, on this machine only.
let server: Server;
let api = '';
const seen: { url: string; method: string; mode: string | undefined; type: string | undefined; body: string; origin?: string }[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
    req.on('end', () => {
      const mode = req.headers['x-rumu-mode'] as string | undefined;
      seen.push({ url: req.url ?? '', method: req.method ?? '', mode, type: req.headers['content-type'], body, ...(req.headers.origin ? { origin: req.headers.origin } : {}) });
      if (mode === 'needs-origin' && !req.headers.origin) return void (res.writeHead(403, { 'content-type': 'application/json' }), res.end(JSON.stringify({ error: { code: 'origin_not_allowed', message: 'no' } })));
      const send = (status: number, text: string): void => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(text); };
      if (mode === 'rate_limited') return send(429, JSON.stringify({ error: { code: 'rate_limited', message: 'slow down', retry_after_s: 60 } }));
      if (mode === 'malformed') return send(200, '{"v":1,"narrative":{"v":1,"lang":"e');
      if (mode === 'empty') return send(200, JSON.stringify({ v: 1 }));
      const narrative = fakeAnswer(JSON.parse(body), mode === 'wrong-number' ? 'wrong-number' : 'ok').answer;
      send(200, JSON.stringify({ v: 1, narrative, model: 'fake', usage: { input_tokens: 0, output_tokens: 0 } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise((resolve) => server.close(resolve)); });

const c = CASES.find((x) => x.id === 'en-ios-short')!;

describe('httpNarrator', () => {
  it('posts exactly the request to /v1/narrative and returns the narrative', async () => {
    seen.length = 0;
    const answer = await httpNarrator(api + '/')(requestFor(c));
    expect(answer).toEqual(fakeAnswer(requestFor(c), 'ok').answer);
    expect(seen).toEqual([{ url: '/v1/narrative', method: 'POST', mode: undefined, type: 'application/json', body: JSON.stringify(requestFor(c)) }]);
  });
  it('presents the configured origin, which a deployed Worker asks for, and none otherwise', async () => {
    await expect(httpNarrator(api, { mode: 'needs-origin' })(requestFor(c))).rejects.toThrow('HTTP 403: origin_not_allowed');
    seen.length = 0;
    await httpNarrator(api, { mode: 'needs-origin', origin: 'https://app.example' })(requestFor(c));
    expect(seen[0]?.origin).toBe('https://app.example');
  });
  it('passes a mode to the dev server and scores what comes back', async () => {
    const result = await runEval({ name: 'http:wrong-number', narrate: httpNarrator(api, { mode: 'wrong-number' }) }, [c]);
    expect(result.summary.reasons['stat-wrong']).toBe(1);
    expect(result.summary.errors).toBe(0);
  });
  it.each([
    ['an error code', 'rate_limited', 'HTTP 429: rate_limited'],
    ['a body that is not JSON', 'malformed', 'HTTP 200: the body is not JSON'],
    ['an answer without a narrative', 'empty', 'HTTP 200: no narrative in the answer'],
  ])('throws on %s, and the runner records it', async (_name, mode, message) => {
    await expect(httpNarrator(api, { mode })(requestFor(c))).rejects.toThrow(message);
    const result = await runEval({ name: 'http', narrate: httpNarrator(api, { mode }) }, [c]);
    expect(result.chats[0]).toMatchObject({ ok: false, error: message });
  });
  it('throws when nothing answers', async () => {
    await expect(httpNarrator('http://127.0.0.1:9', { timeoutMs: 2000 })(requestFor(c))).rejects.toThrow();
  });
});
