// The promise: the backend stores no request or answer content and logs none. A marker is put
// everywhere a request can carry text, every way a request can end is run, and then everything
// the Worker wrote anywhere is searched for it.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NarrativeRequest } from '../src/contract.ts';
import { consoleLog } from '../src/log.ts';
import { createWorker } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';

const MARKER = 'zebra-umbrella-41';
const ADDRESS = '203.0.113.77';
const KEY = 'sk-secret-key';

const marked = {
  v: 1,
  lang: 'en',
  names: { you: `${MARKER} you`, them: `${MARKER} them` },
  stats: { totals: { messages: 3 }, [`${MARKER} key`]: { A: `${MARKER} value` } },
  excerpts: [{ id: `${MARKER}-id`, iso: '2025-03-01T10:00:00', sender: 'you', text: `i said ${MARKER}`, why: 'safety' }],
} as unknown as NarrativeRequest;
const written = modelMessage({ content: [{ type: 'text', text: JSON.stringify({ headline: MARKER }) }] });

const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace', 'table', 'dir'] as const;
afterEach(() => vi.restoreAllMocks());

/** Sends one request through the real Worker and returns everything it wrote. */
async function run(opts: { body?: string; model?: () => Promise<Response>; env?: object; path?: string; origin?: string; repeat?: number; breakHeaders?: boolean } = {}) {
  const printed: unknown[] = [];
  for (const m of METHODS) vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { printed.push(args); });
  const sent: string[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => { sent.push(String(init.body)); return (opts.model ?? (async () => Response.json(written)))(); }) as unknown as typeof fetch;
  const { namespace, storage } = fakeLedger();
  const worker = createWorker({ fetcher, log: consoleLog, now: Date.now });
  let response = '';
  for (let i = 0; i < (opts.repeat ?? 1); i++) {
    const request = new Request(`https://api.example${opts.path ?? '/v1/narrative'}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: opts.origin ?? APP, 'cf-connecting-ip': ADDRESS, 'user-agent': MARKER, referer: `https://x.example/${MARKER}` },
      body: opts.body ?? JSON.stringify(marked),
    });
    if (opts.breakHeaders) {
      const get = request.headers.get.bind(request.headers);
      request.headers.get = (name) => { if (name === 'cf-connecting-ip') throw new Error(`${MARKER} ${ADDRESS}`); return get(name); };
    }
    const res = await worker.fetch(request, { ...settings({ ANTHROPIC_API_KEY: KEY }), LEDGER: namespace, ...opts.env });
    response = `${res.status} ${JSON.stringify([...res.headers])} ${await res.text()}`;
  }
  const stored = [...storage.written, JSON.stringify([...storage.data])].join('\n');
  return { traces: `${JSON.stringify(printed)}\n${stored}`, printed, stored, sent, response };
}

const expectClean = (traces: string) => { for (const secret of [MARKER, 'zebra', ADDRESS, '203.0.113', KEY]) expect(traces).not.toContain(secret); };

describe('nothing a person wrote is kept', () => {
  it('a narrative that worked: the model saw the marker, the log and the storage did not', async () => {
    const r = await run();
    expect(r.response).toMatch(/^200 /);
    expect(r.sent.join()).toContain(MARKER);
    expect(r.printed).toHaveLength(1);
    expect(r.stored).toContain('spent');
    expectClean(r.traces);
  });

  const failing = (status: number) => async () => Response.json({ error: { message: `bad text: ${MARKER}` } }, { status });
  it.each([
    ['the model declines', { model: async () => Response.json({ ...written, stop_reason: 'refusal', stop_details: { explanation: MARKER } }) }, 422],
    ['the model stops early', { model: async () => Response.json({ ...written, stop_reason: 'max_tokens' }) }, 502],
    ['the model writes something that is not JSON', { model: async () => Response.json({ ...written, content: [{ type: 'text', text: MARKER }] }) }, 502],
    ['the provider quotes the request in an error', { model: failing(400) }, 502],
    ['the provider is busy', { model: failing(529) }, 502],
    ['the connection breaks with the text in the error', { model: async () => { throw new Error(MARKER); } }, 502],
    ['the body is cut off', { body: JSON.stringify(marked).slice(0, -5) }, 400],
    ['a field is wrong', { body: JSON.stringify({ ...marked, lang: MARKER }) }, 400],
    ['a field is unknown', { body: JSON.stringify({ ...marked, [MARKER]: 1 }) }, 400],
    ['an excerpt is too long', { body: JSON.stringify({ ...marked, excerpts: [{ ...marked.excerpts[0], text: MARKER.repeat(400) }] }) }, 413],
    ['the body is too large', { body: MARKER.repeat(20_000) }, 413],
    ['the address holds text', { path: `/${MARKER}?q=${MARKER}` }, 404],
    ['the origin is not allowed', { origin: `https://${MARKER}.example` }, 403],
    ['the client asks too often', { env: { NARRATIVE_PER_HOUR: '1' }, repeat: 2 }, 429],
    ['the budget is used up', { env: { DAILY_BUDGET_USD: '0' } }, 503],
    ['our own code fails', { breakHeaders: true }, 500],
  ])('also when %s', async (_name, opts, status) => {
    const r = await run(opts);
    expect(r.response).toMatch(new RegExp(`^${status} `));
    expect(r.printed.length).toBeGreaterThan(0);
    expectClean(r.traces);
    // Refusals do not send the text back either, where a proxy might keep it.
    expect(r.response).not.toContain(MARKER);
  });

  it('the source has one place that logs and none that stores anything else', () => {
    const dir = new URL('../src/', import.meta.url);
    for (const name of readdirSync(dir)) {
      const code = readFileSync(new URL(name, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (name !== 'log.ts') expect(code, name).not.toMatch(/\bconsole\b/);
      if (name !== 'ledger.ts') expect(code, name).not.toMatch(/\bstorage\b/);
      expect(code, name).not.toMatch(/\bcaches\b|KVNamespace|R2Bucket|D1Database|AnalyticsEngine|sendBeacon/);
    }
  });
});
