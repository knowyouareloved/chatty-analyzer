// The app is tested against the dev server and used against the Worker. The same requests must
// get the same status and code from both, or the app's tests prove nothing.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startDevServer, type DevServer } from '../dev-server.mjs';
import { FAKES } from '../dev/fakes.mjs';
import { jobAt } from '../src/endpoints.ts';
import { createWorker } from '../src/worker.ts';
import { settings } from './helpers/env.ts';
import { png, screenshotRequest } from './helpers/images.ts';
import { EVERY_JOB, SAMPLES } from './helpers/jobs.ts';
import { modelMessage } from './helpers/model.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { sampleRequest } from './helpers/request.ts';

const origin = 'http://localhost:5173';
let dev: DevServer;
beforeAll(async () => { dev = await startDevServer({ allowOrigin: origin }); });
afterAll(() => dev.close());

const json = { 'content-type': 'application/json', origin };
const good = JSON.stringify(sampleRequest());
const post = (body: string, headers: Record<string, string> = json) => ({ method: 'POST', headers, body });

const cases: [name: string, path: string, init: RequestInit][] = [
  ['health', '/v1/health', { headers: { origin } }],
  ['health by POST', '/v1/health', post('{}')],
  ...EVERY_JOB.map(([job, { path, body }]): (typeof cases)[number] => [`a good request: ${job}`, path, post(JSON.stringify(body()))]),
  ['a preflight', '/v1/narrative', { method: 'OPTIONS', headers: { origin } }],
  ['another site', '/v1/narrative', post(good, { ...json, origin: 'https://elsewhere.example' })],
  ['the wrong method', '/v1/narrative', { headers: { origin } }],
  ['the wrong type', '/v1/narrative', post(good, { origin, 'content-type': 'text/plain' })],
  ['the wrong address', '/v2/narrative', post(good)],
  ['broken JSON', '/v1/narrative', post('{')],
  ['an extra field', '/v1/narrative', post(JSON.stringify({ ...sampleRequest(), extra: 1 }))],
  ['a reply request without its message', '/v1/replies', post(JSON.stringify({ ...SAMPLES.replies.body(), incoming: {} }))],
  ['a reply request that is too long', '/v1/replies', post(JSON.stringify({ ...SAMPLES.replies.body(), note: 'x'.repeat(201) }))],
  ['too much for a reply request', '/v1/replies', post(JSON.stringify({ pad: 'x'.repeat(33_000) }))],
  ['a picture with too many pixels', '/v1/read-screenshot', post(JSON.stringify(screenshotRequest(png(3000, 100), 'image/png')))],
  ['a picture that is none', '/v1/read-screenshot', post(JSON.stringify(screenshotRequest([1, 2, 3])))],
  ['a request sent to the wrong route', '/v1/replies', post(good)],
  ['too much', '/v1/narrative', post(JSON.stringify({ pad: 'x'.repeat(140_000) }))],
];

it.each(cases)('%s: the dev server and the Worker agree', async (_name, path, init) => {
  // The pretend model writes what the dev server's fake writes, so whole answers compare.
  const fetcher = (async () => {
    const written = FAKES[jobAt(path) ?? 'narrative'].answer(JSON.parse(String(init.body)), 'ok');
    return Response.json(modelMessage({ content: [{ type: 'text', text: JSON.stringify(written) }] }));
  }) as unknown as typeof fetch;
  const worker = createWorker({ fetcher, log: () => undefined, now: Date.now });
  const real = await worker.fetch(new Request(`https://api.example${path}`, init), { ...settings({ ALLOWED_ORIGINS: origin }), LEDGER: fakeLedger().namespace });
  const fake = await fetch(dev.origin + path, init);

  const read = async (r: Response) => {
    const text = await r.text();
    const body = text ? JSON.parse(text) : null;
    if (body?.v === 1 && body.usage) { delete body.model; delete body.usage; }
    return { status: r.status, body, cors: r.headers.get('access-control-allow-origin'), cache: r.headers.get('vary') };
  };
  expect(await read(fake)).toEqual(await read(real));
});
