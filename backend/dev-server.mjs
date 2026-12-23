// RUMU's backend without Cloudflare, a key or a network: the same routes, answered by the fake
// models in dev/. For development, the app's tests and the evaluation. Never deploy this.
//
//   node backend/dev-server.mjs [--port 8787] [--mode ok] [--allow-origin http://localhost:5173] [--slow-ms 3000]
//
// Needs no build: Node 22.18 or later reads the TypeScript it shares with the Worker (addresses,
// request checks, origins, error codes) and with the core as it is.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import './dev/load-core.mjs';
import { FAKES } from './dev/fakes.mjs';
import { corsHeaders, preflightHeaders } from './src/cors.ts';
import { ApiError, STATUS } from './src/errors.ts';

const { ENDPOINTS, jobAt, JOBS } = await import('./src/endpoints.ts');

const ERROR_MODES = /** @type {import('./src/errors.ts').ErrorCode[]} */ (Object.keys(STATUS));

/** Every mode, in the order the help prints them. Choose one with setMode, with --mode, or for
 *  one request with ?mode=... or the header x-rumu-mode (the last two win). */
export const MODES = /** @type {readonly string[]} */ ([
  'ok',
  ...new Set(Object.values(FAKES).flatMap((fake) => fake.modes)), // the faults of each route, see dev/
  'malformed', // 200 whose body stops in the middle of the JSON
  'stall-body', // 200, the first half of the body, and then nothing more until the client leaves
  'slow', // a true answer after slowMs
  'drop', // the connection closes without an answer
  'down', // the health check fails too
  'rate_limited_day', // rate_limited, for the rest of the day instead of the hour
  ...ERROR_MODES, // the error answer with that code
]);

/** @param {string} mode */
function knownMode(mode) {
  if (!MODES.includes(mode)) throw new ApiError('bad_request', `There is no mode "${mode}". Modes: ${MODES.join(', ')}.`);
  return mode;
}

/** @param {string} mode @returns {ApiError | null} */
function errorFor(mode) {
  const code = ERROR_MODES.find((c) => c === (mode === 'rate_limited_day' ? 'rate_limited' : mode));
  if (!code) return null;
  /** @type {Record<string, { retryAfterS: number, scope?: 'hour' | 'day' }>} */
  const more = { rate_limited: { retryAfterS: 60, scope: 'hour' }, rate_limited_day: { retryAfterS: 30_000, scope: 'day' }, budget_exhausted: { retryAfterS: 3600 } };
  return new ApiError(code, `The dev server was asked to answer ${code}.`, more[mode]);
}

/** @param {import('node:http').IncomingMessage} req @param {number} maxBytes @returns {Promise<unknown>} */
async function readJson(req, maxBytes) {
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Read to the end even when it is too large, so that the client gets the answer.
    if (size <= maxBytes) chunks.push(chunk);
  }
  if (size > maxBytes) throw new ApiError('too_large', `The body is larger than ${maxBytes} bytes.`);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError('bad_request', 'The body is not JSON.');
  }
}

/**
 * @typedef {object} DevServerOptions
 * @property {number} [port] 0 (the default) takes any free port
 * @property {string} [allowOrigin] the one web origin that may call it; by default any page on
 *   this machine (localhost or 127.0.0.1, any port)
 * @property {string} [mode] what the fake models do until setMode is called
 * @property {number} [slowMs] how long the slow mode waits
 * @typedef {object} DevServer
 * @property {string} origin for example http://127.0.0.1:8787
 * @property {(mode: string) => void} setMode
 * @property {() => Promise<void>} close
 */

/** What each fake calls itself, in the answer's `model`. */
const MODEL = { narrative: 'fake-narrator', replies: 'fake-replier', screenshot: 'fake-reader' };

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** @param {DevServerOptions} [options] @returns {Promise<DevServer>} */
export async function startDevServer({ port = 0, mode = 'ok', allowOrigin, slowMs = 3000 } = {}) {
  let current = knownMode(mode);
  /** @param {string} origin */
  const allowed = (origin) => (allowOrigin ? origin === allowOrigin : LOCAL.test(origin));
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin ?? '';
    const cors = allowed(origin) ? corsHeaders(origin) : {};
    /** @param {number} status @param {unknown} body */
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin', ...cors });
      res.end(JSON.stringify(body));
    };
    try {
      // Like the Worker: a page elsewhere is refused. A tool without an origin is let in, which
      // the Worker does for the health check only.
      if (origin && !allowed(origin)) throw new ApiError('origin_not_allowed', 'This site may not use this backend.');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { vary: 'Origin', ...(origin ? preflightHeaders(origin, 'content-type, x-rumu-mode') : {}) });
        return res.end();
      }
      const url = new URL(req.url ?? '/', 'http://dev');
      const now = knownMode(String(url.searchParams.get('mode') ?? req.headers['x-rumu-mode'] ?? current));
      if (now === 'down') throw new ApiError('upstream_failed', 'The dev server is playing dead.', { status: 503 });
      if (url.pathname === '/v1/health') {
        if (req.method !== 'GET') throw new ApiError('bad_request', 'Use GET here.', { status: 405 });
        return json(200, { ok: true, v: 1, features: Object.fromEntries(JOBS.map((job) => [job, true])) });
      }
      const job = jobAt(url.pathname);
      if (!job) throw new ApiError('bad_request', 'There is nothing at this address.', { status: 404 });
      if (req.method !== 'POST') throw new ApiError('bad_request', 'Use POST here.', { status: 405 });
      if (!/^application\/json\s*(;|$)/i.test(req.headers['content-type'] ?? '')) throw new ApiError('bad_request', 'Send application/json.', { status: 415 });
      const endpoint = ENDPOINTS[job];
      const request = endpoint.validate(await readJson(req, endpoint.bodyBytes));
      const failure = errorFor(now);
      if (failure) throw failure;
      if (now === 'drop') return res.destroy();
      if (now === 'slow') await new Promise((resolve) => setTimeout(resolve, slowMs));
      const answer = FAKES[job].answer(request, now);
      // Roughly what a model would count; a picture is not counted by its text.
      const tokens = (/** @type {unknown} */ value) => Math.ceil(JSON.stringify(value, (key, v) => (key === 'data' ? undefined : v)).length / 4);
      const usage = { input_tokens: tokens(request), output_tokens: tokens(answer) };
      const body = { v: 1, [endpoint.key]: answer, model: MODEL[job], usage };
      if (now !== 'malformed' && now !== 'stall-body') return json(200, body);
      const text = JSON.stringify(body);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', ...cors });
      res.write(text.slice(0, text.length / 2));
      if (now === 'malformed') res.end();
      return undefined;
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError('upstream_failed', 'The dev server failed.', { status: 500 });
      if (error !== e) console.error(e);
      return json(error.status, error.body());
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(undefined));
  });
  const address = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    origin: `http://127.0.0.1:${address.port}`,
    setMode: (next) => { current = knownMode(next); },
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}

/** Runs from the command line. @param {string[]} argv */
async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string', default: '8787' },
      mode: { type: 'string', default: 'ok' },
      'allow-origin': { type: 'string' },
      'slow-ms': { type: 'string', default: '3000' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(`node backend/dev-server.mjs [--port 8787] [--mode ok] [--allow-origin URL] [--slow-ms 3000]\nModes: ${MODES.join(', ')}`);
    return;
  }
  const dev = await startDevServer({ port: Number(values.port), mode: values.mode, allowOrigin: values['allow-origin'], slowMs: Number(values['slow-ms']) });
  console.log(`RUMU dev backend at ${dev.origin} (mode: ${values.mode}, fake models)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
