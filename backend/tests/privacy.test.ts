// The promise: the backend stores no request or answer content and logs none. A marker is put
// everywhere a request can carry text (and inside the picture, for a screenshot), every way a
// request can end is run on every route, and then everything the Worker wrote anywhere is
// searched for it.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { full as replyRequest } from '../../core/tests/helpers/reply.ts';
import { ENDPOINTS, JOBS, type JobName } from '../src/endpoints.ts';
import { consoleLog } from '../src/log.ts';
import { createWorker } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { base64, jpeg, screenshotRequest, segment } from './helpers/images.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';

const MARKER = 'zebra-umbrella-41';
const ADDRESS = '203.0.113.77';
const KEY = 'sk-secret-key';

/** The same value with the marker in every text that is free, however deep. */
const FIXED = new Set(['v', 'lang', 'replyLang', 'vibe', 'sender', 'iso', 'claim', 'date', 'why', 'type']);
const mark = (value: unknown, key = ''): unknown => {
  if (typeof value === 'string') return FIXED.has(key) ? value : `${MARKER.slice(0, 16)} ${key}`.slice(0, key === 'top' ? 16 : 40);
  if (Array.isArray(value)) return value.map((v) => mark(v, key));
  return typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mark(v, k)])) : value;
};
/** The marker as the bytes of a comment inside the picture. Its base64 depends on where it
 *  begins, so what is searched for is the text the request really carries. */
const comment = [...`   ${MARKER.repeat(4)}`].map((c) => c.charCodeAt(0));
const PICTURE = base64(jpeg(723, 1568, { before: segment(0xfe, comment) }));

const MARKED: Record<JobName, Record<string, unknown>> = {
  narrative: {
    v: 1,
    lang: 'en',
    names: { you: `${MARKER} you`, them: `${MARKER} them` },
    stats: { totals: { messages: 3 }, [`${MARKER} key`]: { A: `${MARKER} value` } },
    excerpts: [{ id: `${MARKER}-id`, iso: '2025-03-01T10:00:00', sender: 'you', text: `i said ${MARKER}`, why: 'safety' }],
  },
  replies: withUniqueIds(mark(replyRequest()) as Record<string, unknown>),
  screenshot: screenshotRequest(jpeg(723, 1568, { before: segment(0xfe, comment) })),
};
/** Marking made all ids the same, and a request may not hold one twice. */
function withUniqueIds(request: Record<string, unknown>): Record<string, unknown> {
  let n = 0;
  for (const list of [request.moments, request.evidence]) for (const item of list as { id: string }[]) item.id = `${MARKER}-${n++}`;
  return request;
}
const ANSWERS: Record<JobName, unknown> = {
  narrative: { headline: MARKER },
  replies: { v: 1, lang: 'en', stop: 'none', options: [{ text: MARKER, why: MARKER, basis: [] }] },
  screenshot: { v: 1, messages: [{ sender: 'them', text: MARKER }] },
};
const written = (job: JobName) => modelMessage({ content: [{ type: 'text', text: JSON.stringify(ANSWERS[job]) }] });

const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace', 'table', 'dir'] as const;
afterEach(() => vi.restoreAllMocks());

/** Sends one request through the real Worker and returns everything it wrote. */
async function run(job: JobName, opts: { body?: string; model?: () => Promise<Response>; env?: object; path?: string; origin?: string; repeat?: number; breakHeaders?: boolean } = {}) {
  const printed: unknown[] = [];
  for (const m of METHODS) vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { printed.push(args); });
  const sent: string[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => { sent.push(String(init.body)); return (opts.model ?? (async () => Response.json(written(job))))(); }) as unknown as typeof fetch;
  const { namespace, storage } = fakeLedger();
  const worker = createWorker({ fetcher, log: consoleLog, now: Date.now });
  let response = '';
  for (let i = 0; i < (opts.repeat ?? 1); i++) {
    const request = new Request(`https://api.example${opts.path ?? ENDPOINTS[job].path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: opts.origin ?? APP, 'cf-connecting-ip': ADDRESS, 'user-agent': MARKER, referer: `https://x.example/${MARKER}` },
      body: opts.body ?? JSON.stringify(MARKED[job]),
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

const SECRETS = [MARKER, 'zebra', ADDRESS, '203.0.113', KEY, PICTURE.slice(0, 24), PICTURE.slice(60, 84)];
const expectClean = (traces: string) => { for (const secret of SECRETS) expect(traces).not.toContain(secret); };

describe.each(JOBS)('%s: nothing a person wrote is kept', (job) => {
  const marked = MARKED[job];

  it('an answer that worked: the model saw the marker, the log and the storage did not', async () => {
    const r = await run(job);
    expect(r.response).toMatch(/^200 /);
    expect(r.sent.join()).toContain(job === 'screenshot' ? PICTURE : MARKER);
    expect(r.printed).toHaveLength(1);
    expect(r.stored).toContain('spent');
    expectClean(r.traces);
  });

  const failing = (status: number) => async () => Response.json({ error: { message: `bad text: ${MARKER}` } }, { status });
  it.each([
    ['the model declines', { model: async () => Response.json({ ...written(job), stop_reason: 'refusal', stop_details: { explanation: MARKER } }) }, 422],
    ['the model stops early', { model: async () => Response.json({ ...written(job), stop_reason: 'max_tokens' }) }, 502],
    ['the model writes something that is not JSON', { model: async () => Response.json({ ...written(job), content: [{ type: 'text', text: MARKER }] }) }, 502],
    ['the provider quotes the request in an error', { model: failing(400) }, 502],
    ['the provider is busy', { model: failing(529) }, 502],
    ['the connection breaks with the text in the error', { model: async () => { throw new Error(MARKER); } }, 502],
    ['the body is cut off', { body: JSON.stringify(marked).slice(0, -5) }, 400],
    ['a field is wrong', { body: JSON.stringify({ ...marked, v: MARKER }) }, 400],
    ['a field is unknown', { body: JSON.stringify({ ...marked, [MARKER]: 1 }) }, 400],
    ['the body is too large', { body: MARKER.repeat(100_000) }, 413],
    ['the address holds text', { path: `/${MARKER}?q=${MARKER}` }, 404],
    ['the origin is not allowed', { origin: `https://${MARKER}.example` }, 403],
    ['the client asks too often', { env: { [`${job.toUpperCase()}_PER_HOUR`]: '1' }, repeat: 2 }, 429],
    ['the budget is used up', { env: { DAILY_BUDGET_USD: '0' } }, 503],
    ['the job is switched off', { env: { [job.toUpperCase()]: 'off' } }, 503],
    ['our own code fails', { breakHeaders: true }, 500],
  ])('also when %s', async (_name, opts, status) => {
    const r = await run(job, opts);
    expect(r.response).toMatch(new RegExp(`^${status} `));
    expect(r.printed.length).toBeGreaterThan(0);
    expectClean(r.traces);
    // Refusals do not send the text back either, where a proxy might keep it.
    expect(r.response).not.toContain(MARKER);
  });
});

describe('content that only one route can carry', () => {
  it.each([
    ['an excerpt that is too long', 'narrative', { ...MARKED.narrative, excerpts: [{ id: 'a', iso: '2025-03-01T10:00:00', sender: 'you', text: MARKER.repeat(400), why: 'recent' }] }, 413],
    ['a message to answer that is too long', 'replies', { ...MARKED.replies, incoming: { text: MARKER.repeat(400) } }, 413],
    ['a vibe nobody offers', 'replies', { ...MARKED.replies, vibe: MARKER }, 400],
    ['a picture that is text', 'screenshot', { v: 1, image: { type: 'image/png', data: base64([...MARKER.repeat(9)].map((c) => c.charCodeAt(0))) } }, 400],
    ['a kind of picture that is not taken', 'screenshot', { v: 1, image: { type: `image/${MARKER}`, data: PICTURE } }, 400],
  ] as [string, JobName, object, number][])('%s', async (_name, job, body, status) => {
    const r = await run(job, { body: JSON.stringify(body) });
    expect(r.response).toMatch(new RegExp(`^${status} `));
    expectClean(r.traces + r.response);
  });

  it('a stop called by the model is logged as a stop, without the reason', async () => {
    const stop = { v: 1, lang: 'en', stop: 'minor', options: [] };
    const r = await run('replies', { model: async () => Response.json(modelMessage({ content: [{ type: 'text', text: JSON.stringify(stop) }] })) });
    expect(r.response).toContain('"stop":"minor"');
    expect(r.traces).toContain('\\"stopped\\":true');
    expect(r.traces).not.toContain('minor');
  });
});

describe('the source', () => {
  it('has one place that logs and none that stores anything else', () => {
    const dir = new URL('../src/', import.meta.url);
    for (const name of readdirSync(dir)) {
      const code = readFileSync(new URL(name, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (name !== 'log.ts') expect(code, name).not.toMatch(/\bconsole\b/);
      if (name !== 'ledger.ts') expect(code, name).not.toMatch(/\bstorage\b/);
      expect(code, name).not.toMatch(/\bcaches\b|KVNamespace|R2Bucket|D1Database|AnalyticsEngine|sendBeacon/);
    }
  });
});
