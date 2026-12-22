// The app is tested against the dev server and used against the Worker. The same requests must
// get the same status and code from both, or the app's tests prove nothing.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startDevServer, type DevServer } from '../dev-server.mjs';
import { narrate as fakeNarrate } from '../dev/narrator.mjs';
import type { NarrativeRequest } from '../src/contract.ts';
import { createWorker } from '../src/worker.ts';
import { settings } from './helpers/env.ts';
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
  ['a good request', '/v1/narrative', post(good)],
  ['a preflight', '/v1/narrative', { method: 'OPTIONS', headers: { origin } }],
  ['another site', '/v1/narrative', post(good, { ...json, origin: 'https://elsewhere.example' })],
  ['the wrong method', '/v1/narrative', { headers: { origin } }],
  ['the wrong type', '/v1/narrative', post(good, { origin, 'content-type': 'text/plain' })],
  ['the wrong address', '/v2/narrative', post(good)],
  ['broken JSON', '/v1/narrative', post('{')],
  ['an extra field', '/v1/narrative', post(JSON.stringify({ ...sampleRequest(), extra: 1 }))],
  ['too much', '/v1/narrative', post(JSON.stringify({ pad: 'x'.repeat(140_000) }))],
];

it.each(cases)('%s: the dev server and the Worker agree', async (_name, path, init) => {
  // The pretend model writes what the dev server's narrator writes, so whole answers compare.
  const fetcher = (async () => {
    const written = fakeNarrate(JSON.parse(String(init.body)) as NarrativeRequest);
    return Response.json(modelMessage({ content: [{ type: 'text', text: JSON.stringify(written) }] }));
  }) as unknown as typeof fetch;
  const worker = createWorker({ fetcher, log: () => undefined, now: Date.now });
  const real = await worker.fetch(new Request(`https://api.example${path}`, init), { ...settings({ ALLOWED_ORIGINS: origin }), LEDGER: fakeLedger().namespace });
  const fake = await fetch(dev.origin + path, init);

  const read = async (r: Response) => {
    const text = await r.text();
    const body = text ? JSON.parse(text) : null;
    if (body?.v === 1 && body.narrative) { delete body.model; delete body.usage; }
    return { status: r.status, body, cors: r.headers.get('access-control-allow-origin'), cache: r.headers.get('vary') };
  };
  expect(await read(fake)).toEqual(await read(real));
});
