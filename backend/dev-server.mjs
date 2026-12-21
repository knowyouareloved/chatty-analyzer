// RUMU's backend without Cloudflare, a key or a network: the same routes, answered by the fake
// narrator in dev/. For development, the app's tests and the evaluation. Never deploy this.
//
//   node backend/dev-server.mjs [--port 8787] [--mode ok] [--allow-origin http://localhost:5173] [--slow-ms 3000]
//
// Needs no install and no build: Node 22.18 or later reads the few TypeScript files it shares
// with the Worker (request check, origins, error codes) as they are.
import { createServer } from 'node:http';
import { narrateWith } from './dev/faults.mjs';
import { corsHeaders, preflightHeaders } from './src/cors.ts';
import { ApiError } from './src/errors.ts';
import { LIMITS, validateRequest } from './src/validate.ts';

/** @param {import('node:http').IncomingMessage} req @returns {Promise<unknown>} */
async function readJson(req) {
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Read to the end even when it is too large, so that the client gets the answer.
    if (size <= LIMITS.bodyBytes) chunks.push(chunk);
  }
  if (size > LIMITS.bodyBytes) throw new ApiError('too_large', `The body is larger than ${LIMITS.bodyBytes} bytes.`);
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
 * @property {string} [mode] what the narrator does until setMode is called
 * @typedef {object} DevServer
 * @property {string} origin for example http://127.0.0.1:8787
 * @property {(mode: string) => void} setMode
 * @property {() => Promise<void>} close
 */

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** @param {DevServerOptions} [options] @returns {Promise<DevServer>} */
export async function startDevServer({ port = 0, mode = 'ok', allowOrigin } = {}) {
  let current = mode;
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
        res.writeHead(204, preflightHeaders(origin));
        return res.end();
      }
      const url = new URL(req.url ?? '/', 'http://dev');
      if (url.pathname === '/v1/health') return json(200, { ok: true, v: 1 });
      if (url.pathname !== '/v1/narrative') throw new ApiError('bad_request', 'There is nothing at this address.', { status: 404 });
      if (req.method !== 'POST') throw new ApiError('bad_request', 'Use POST here.', { status: 405 });
      const raw = await readJson(req);
      const request = validateRequest(raw);
      const narrative = narrateWith(request, current);
      const usage = { input_tokens: Math.ceil(JSON.stringify(request).length / 4), output_tokens: Math.ceil(JSON.stringify(narrative).length / 4) };
      return json(200, { v: 1, narrative, model: 'fake-narrator', usage });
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
    setMode: (next) => { current = next; },
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}
