// The Worker under attack: every way found of trying to spend the owner's money, to slip past
// the limits or to get a user's words echoed, with the injected fakes. All of these hold;
// they are kept so that they go on holding.
import { describe, expect, it, vi } from 'vitest';
import type { LogLine } from '../src/log.ts';
import { ENDPOINTS, JOBS } from '../src/endpoints.ts';
import { LIMITS } from '../src/validate.ts';
import { createWorker } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { EVERY_JOB, SAMPLES } from './helpers/jobs.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { sampleRequest } from './helpers/request.ts';

const MARKER = 'zq7-private-words';

function backend(env = settings(), model: () => Promise<Response> = async () => Response.json(modelMessage())) {
  const fetcher = vi.fn(model);
  const log: LogLine[] = [];
  const now = Date.UTC(2026, 2, 2, 12);
  const ledger = fakeLedger();
  const worker = createWorker({ fetcher: fetcher as unknown as typeof fetch, log: (line) => log.push(line), now: () => now });
  const send = async (init: RequestInit & { path?: string; ip?: string } = {}) => {
    const { path = '/v1/narrative', ip = '198.51.100.7', ...rest } = init;
    const headers = new Headers({ origin: APP, 'content-type': 'application/json', 'cf-connecting-ip': ip, ...(rest.headers as Record<string, string> | undefined) });
    for (const [k, v] of [...headers]) if (v === '') headers.delete(k);
    const method = rest.method ?? 'POST';
    const body = method === 'POST' ? (rest.body ?? JSON.stringify(sampleRequest())) : undefined;
    const res = await worker.fetch(new Request(`https://api.example${path}`, { ...rest, method, headers, body, ...(body instanceof ReadableStream ? { duplex: 'half' } : {}) } as RequestInit), { ...env, LEDGER: ledger.namespace });
    const text = await res.text();
    return { status: res.status, text, code: (text ? JSON.parse(text) : null)?.error?.code as string | undefined, headers: res.headers };
  };
  const spent = async () => ((await ledger.storage.asStorage().get('day')) as { spent: number } | undefined)?.spent ?? 0;
  return { send, fetcher, log, ledger, spent };
}

describe('attack: spending on a new route by the ways that failed on the first', () => {
  it.each(JOBS.flatMap((job) => ([
    ['a preflight', { method: 'OPTIONS' }],
    ['GET', { method: 'GET' }],
    ['no origin', { headers: { origin: '' } }],
    ['another site', { headers: { origin: `${APP}.evil.example` } }],
    ['text/plain, which needs no preflight', { headers: { 'content-type': 'text/plain' } }],
    ['the picture itself instead of JSON', { headers: { 'content-type': 'image/jpeg' } }],
    ['half of its JSON', { body: JSON.stringify(SAMPLES[job].body()).slice(0, -3) }],
    ['one field too many', { body: JSON.stringify({ ...SAMPLES[job].body(), debug: true }) }],
    ['a body over the limit that lies about its length', { body: 'x'.repeat(ENDPOINTS[job].bodyBytes + 1), headers: { 'content-length': '10' } }],
    ['an address with a slash too many', { path: `${ENDPOINTS[job].path}/` }],
  ] as [string, RequestInit & { path?: string }][]).map(([name, init]) => [job, name, init] as const)))('%s: %s', async (job, _name, init) => {
    const b = backend();
    const r = await b.send({ path: ENDPOINTS[job].path, ...(init.method ? {} : { body: JSON.stringify(SAMPLES[job].body()) }), ...init });
    expect(r.status === 204 || r.status >= 400).toBe(true);
    expect(b.fetcher).not.toHaveBeenCalled();
    expect(await b.spent()).toBe(0);
  });
});

describe('attack: spending without a narrative request', () => {
  it.each([
    ['a preflight', { method: 'OPTIONS' }],
    ['GET on the narrative route', { method: 'GET' }],
    ['PUT on the narrative route', { method: 'PUT' }],
    ['the health check', { method: 'GET', path: '/v1/health' }],
    ['a POST to the health check', { path: '/v1/health' }],
    ['another address', { path: '/v1/narrative/' }],
    ['an upper-case address', { path: '/V1/NARRATIVE' }],
    ['no origin', { headers: { origin: '' } }],
    ['the origin "null" of a sandboxed page', { headers: { origin: 'null' } }],
    ['an origin that only starts like the app', { headers: { origin: `${APP}.evil.example` } }],
    ['the app\'s origin with a port', { headers: { origin: `${APP}:8443` } }],
    ['the app\'s origin over http', { headers: { origin: APP.replace('https', 'http') } }],
    ['the app\'s origin in upper case', { headers: { origin: APP.toUpperCase() } }],
    ['text/plain, which needs no preflight', { headers: { 'content-type': 'text/plain' } }],
    ['a form post, which needs no preflight', { headers: { 'content-type': 'application/x-www-form-urlencoded' } }],
    ['a body that is not JSON', { body: '{"v":1,' }],
    ['a body with one field too many', { body: JSON.stringify({ ...sampleRequest(), debug: true }) }],
    ['a body over the limit that lies about its length', { body: 'x'.repeat(LIMITS.bodyBytes + 1), headers: { 'content-length': '10' } }],
  ] as [string, RequestInit & { path?: string }][])('%s reaches neither the ledger nor the model', async (_name, init) => {
    const b = backend();
    const r = await b.send(init);
    expect(r.status === 204 || r.status >= 400 || init.path === '/v1/health').toBe(true);
    expect(b.fetcher).not.toHaveBeenCalled();
    expect(await b.spent()).toBe(0);
  });

  it('a body that arrives slowly and never ends is cut at the limit, not collected', async () => {
    const b = backend();
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 16_384;
        controller.enqueue(new Uint8Array(16_384).fill(120));
      },
    });
    const r = await b.send({ body, headers: { 'content-length': '' } });
    expect(r.code).toBe('too_large');
    expect(sent).toBeLessThanOrEqual(LIMITS.bodyBytes + 3 * 16_384);
    expect(b.fetcher).not.toHaveBeenCalled();
  });
});

describe('attack: the limits', () => {
  it('requests that arrive together cannot take more than the hourly allowance', async () => {
    const b = backend(settings({ NARRATIVE_PER_HOUR: '3', NARRATIVE_PER_DAY: '15' }));
    const answers = await Promise.all(Array.from({ length: 12 }, () => b.send()));
    expect(answers.filter((r) => r.status === 200)).toHaveLength(3);
    expect(answers.filter((r) => r.code === 'rate_limited')).toHaveLength(9);
    expect(b.fetcher).toHaveBeenCalledTimes(3);
  });

  it('requests that arrive together, from many addresses, cannot spend past the daily cap', async () => {
    // Worst case of one call: 12,000 output tokens at 10 = 0.12 USD and a little input. A cap
    // of 0.30 USD has room for two.
    const b = backend(settings({ DAILY_BUDGET_USD: '0.30' }));
    const answers = await Promise.all(Array.from({ length: 20 }, (_, i) => b.send({ ip: `203.0.113.${i}` })));
    expect(answers.filter((r) => r.status === 200)).toHaveLength(2);
    // The others are told to come back in a moment, not tomorrow: most of this money comes back.
    expect(answers.filter((r) => r.code === 'upstream_failed' && r.text.includes('retry_after_s":15'))).toHaveLength(18);
    expect(b.fetcher).toHaveBeenCalledTimes(2);
  });

  it('each job has its own count: using up one leaves the others, and none can be used through another', async () => {
    const b = backend(settings({ NARRATIVE_PER_HOUR: '1', REPLIES_PER_HOUR: '2', SCREENSHOT_PER_HOUR: '1' }), async () => Response.json(SAMPLES.screenshot.message()));
    const ask = (job: 'narrative' | 'replies' | 'screenshot') => b.send({ path: SAMPLES[job].path, body: JSON.stringify(SAMPLES[job].body()) });
    const codes = [];
    for (const job of ['narrative', 'narrative', 'replies', 'screenshot', 'replies', 'replies', 'screenshot'] as const) codes.push((await ask(job)).code);
    expect(codes).toEqual([undefined, 'rate_limited', undefined, undefined, undefined, 'rate_limited', 'rate_limited']);
  });

  it.each(EVERY_JOB)('%s: a crowd asking at once gets what the day can pay for, and no more', async (_job, { path, body, message }) => {
    const b = backend(settings({ DAILY_BUDGET_USD: '0.30' }), async () => Response.json(message()));
    const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => b.send({ path, body: JSON.stringify(body()), ip: `203.0.113.${i}` })));
    const served = answers.filter((r) => r.status === 200).length;
    expect(served).toBeGreaterThan(0);
    expect(answers.filter((r) => r.code === 'upstream_failed')).toHaveLength(40 - served);
    expect(b.fetcher).toHaveBeenCalledTimes(served);
    expect(await b.spent()).toBe(served * 26_000);
  });

  it('headers a client can write do not change who it is counted as', async () => {
    const b = backend(settings({ NARRATIVE_PER_HOUR: '1' }));
    expect((await b.send()).status).toBe(200);
    const tries: Record<string, string>[] = [{ 'x-forwarded-for': '203.0.113.9' }, { 'x-real-ip': '203.0.113.9' }, { forwarded: 'for=203.0.113.9' }, { 'true-client-ip': '203.0.113.9' }, { 'x-rumu-mode': 'ok' }, { 'user-agent': 'another browser' }];
    for (const headers of tries) {
      expect((await b.send({ headers })).code, JSON.stringify(headers)).toBe('rate_limited');
    }
  });

  it('other addresses in the same IPv6 household are the same client; hiding the address frees nobody', async () => {
    const b = backend(settings({ NARRATIVE_PER_HOUR: '1' }));
    expect((await b.send({ ip: '2001:db8:1:2:aaaa::1' })).status).toBe(200);
    expect((await b.send({ ip: '2001:db8:1:2:bbbb::2' })).code).toBe('rate_limited');
    expect((await b.send({ ip: 'not an address' })).status).toBe(200);
    expect((await b.send({ headers: { 'cf-connecting-ip': '' } })).code).toBe('rate_limited');
  });

  it.each([
    ['a provider that is down', async () => new Response('busy', { status: 529 }), 0],
    ['a provider that refuses the key', async () => new Response('no', { status: 401 }), 0],
  ] as [string, () => Promise<Response>, number][])('%s costs nothing, and still counts as an attempt', async (_name, model, cost) => {
    const b = backend(settings({ NARRATIVE_PER_HOUR: '2' }), model);
    expect((await b.send()).code).toBe('upstream_failed');
    expect(await b.spent()).toBe(cost);
    expect((await b.send()).code).toBe('upstream_failed');
    expect((await b.send()).code).toBe('rate_limited');
  });

  it.each([
    ['an answer that never arrives', async () => { throw new DOMException('timed out', 'TimeoutError'); }],
    ['an answer that is cut off', async () => new Response('{"content":[{"type":"te', { status: 200 })],
    ['an answer without its token counts', async () => Response.json({ ...modelMessage(), usage: undefined })],
  ] as [string, () => Promise<Response>][])('%s is counted at its worst, because it may have been paid for', async (_name, model) => {
    const b = backend(settings(), model);
    await b.send();
    expect(await b.spent()).toBeGreaterThanOrEqual(120_000);
  });
});

describe('attack: getting the user\'s words echoed', () => {
  const withMarker = (change: (r: Record<string, unknown>) => unknown): string => JSON.stringify(change(JSON.parse(JSON.stringify(sampleRequest())) as Record<string, unknown>));
  it.each([
    ['as a field name', withMarker((r) => ({ ...r, [MARKER]: 1 }))],
    ['as the language', withMarker((r) => ({ ...r, lang: MARKER }))],
    ['as a sender', withMarker((r) => ({ ...r, excerpts: [{ id: 'a', iso: '2025-03-01T10:00:00', sender: MARKER, text: 'x', why: 'recent' }] }))],
    ['as a reason', withMarker((r) => ({ ...r, excerpts: [{ id: 'a', iso: '2025-03-01T10:00:00', sender: 'you', text: 'x', why: MARKER }] }))],
    ['as a date', withMarker((r) => ({ ...r, excerpts: [{ id: 'a', iso: MARKER, sender: 'you', text: 'x', why: 'recent' }] }))],
    ['as an id used twice', withMarker((r) => ({ ...r, excerpts: [1, 2].map(() => ({ id: MARKER, iso: '2025-03-01T10:00:00', sender: 'you', text: 'x', why: 'recent' })) }))],
    ['as a key of the stats, too long', withMarker((r) => ({ ...r, stats: { [MARKER.repeat(20)]: 1 } }))],
    ['in broken JSON', `{"names":{"you":"${MARKER}"`],
    ['in bytes that are not UTF-8', new Uint8Array([...new TextEncoder().encode(`{"x":"${MARKER}`), 0xff, 0xfe])],
  ] as [string, BodyInit][])('%s: neither the answer nor the log repeats them', async (_name, body) => {
    const b = backend();
    const r = await b.send({ body });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.text).not.toContain(MARKER);
    expect(JSON.stringify(b.log)).not.toContain(MARKER);
  });

  it('nor does the address a request was sent to', async () => {
    const b = backend();
    const r = await b.send({ path: `/v1/${MARKER}?q=${MARKER}`, method: 'GET' });
    expect(r.text + JSON.stringify(b.log)).not.toContain(MARKER);
  });

  it('nor does what the provider says when it refuses or fails', async () => {
    for (const model of [
      async () => new Response(JSON.stringify({ error: { message: `cannot process: ${MARKER}` } }), { status: 400 }),
      async () => Response.json({ ...modelMessage(), stop_reason: 'refusal', content: [{ type: 'text', text: `I will not write about ${MARKER}` }] }),
      async () => Response.json({ ...modelMessage(), stop_reason: 'max_tokens', content: [{ type: 'text', text: `{"v":1,"headline":"${MARKER}` }] }),
    ]) {
      const b = backend(settings(), model);
      const r = await b.send();
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.text + JSON.stringify(b.log)).not.toContain(MARKER);
    }
  });
});

describe('attack: answers a page may and may not read', () => {
  it.each([
    ['the app', APP, 200, APP],
    ['another site', 'https://evil.example', 403, null],
    ['a sandboxed page', 'null', 403, null],
  ])('%s', async (_name, origin, status, allowed) => {
    const b = backend();
    for (const method of ['POST', 'OPTIONS']) {
      const r = await b.send({ method, headers: { origin } });
      expect(r.status).toBe(method === 'OPTIONS' && status === 200 ? 204 : status);
      expect(r.headers.get('access-control-allow-origin')).toBe(allowed);
      expect(r.headers.get('access-control-allow-origin')).not.toBe('*');
      expect(r.headers.get('vary')).toBe('Origin');
    }
  });
  it('a refusal by the model and an answer cut short have their own codes', async () => {
    const refusal = backend(settings(), async () => Response.json({ ...modelMessage(), stop_reason: 'refusal' }));
    expect(await refusal.send()).toMatchObject({ status: 422, code: 'refused' });
    const cut = backend(settings(), async () => Response.json({ ...modelMessage(), stop_reason: 'max_tokens' }));
    expect(await cut.send()).toMatchObject({ status: 502, code: 'upstream_failed' });
  });
});
