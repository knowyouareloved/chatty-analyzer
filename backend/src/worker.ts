// The Worker's request handler. Everything it touches outside itself (the network, the clock,
// the log) is passed in, so that every path can be tested in plain Node.
import { readJsonBody } from './body.ts';
import { readConfig, type Config, type Settings } from './config.ts';
import { corsHeaders, preflightHeaders } from './cors.ts';
import { ApiError } from './errors.ts';
import { LedgerClient } from './ledger.ts';
import type { Log, LogLine } from './log.ts';
import { narrate } from './narrate.ts';
import { LIMITS, validateRequest } from './validate.ts';

export type Env = Settings & { LEDGER?: DurableObjectNamespace };

export interface Deps {
  fetcher: typeof fetch;
  log: Log;
  now: () => number;
}

/** Why no narrative can be written right now, whoever asks; null when one can. */
function unavailable(env: Env, config: Config): ApiError | null {
  if (!config.enabled) return new ApiError('upstream_failed', 'The narrative is switched off.', { status: 503 });
  if (config.missing.length > 0 || !env.LEDGER) return new ApiError('upstream_failed', 'The backend is not set up yet.', { status: 503 });
  if (config.unpriced.length > 0) return new ApiError('budget_exhausted', 'No spending is allowed yet.');
  return null;
}

async function route(request: Request, env: Env, config: Config, deps: Deps, facts: Partial<LogLine>): Promise<unknown> {
  const { pathname } = new URL(request.url);
  facts.route = pathname === '/v1/narrative' ? 'narrative' : pathname === '/v1/health' ? 'health' : 'other';
  const down = unavailable(env, config);
  if (down && config.enabled) {
    const names = [...config.missing, ...config.unpriced, ...(env.LEDGER ? [] : ['LEDGER'])];
    if (names.length > 0) facts.settings = names;
  }
  if (pathname === '/v1/health') {
    if (request.method !== 'GET') throw new ApiError('bad_request', 'Use GET here.', { status: 405 });
    if (down) throw down;
    return { ok: true, v: 1 };
  }
  if (pathname !== '/v1/narrative') throw new ApiError('bad_request', 'There is nothing at this address.', { status: 404 });
  if (request.method !== 'POST') throw new ApiError('bad_request', 'Use POST here.', { status: 405 });
  if (!request.headers.get('origin')) throw new ApiError('origin_not_allowed', 'Only the app may ask for a narrative.');
  if (down) throw down;
  const { value, bytes } = await readJsonBody(request, LIMITS.bodyBytes);
  facts.bytes_in = bytes;
  const wanted = validateRequest(value);
  facts.excerpts = wanted.excerpts.length;
  // unavailable() has made sure that the binding is there.
  const ledger = new LedgerClient(env.LEDGER as DurableObjectNamespace);
  return narrate(wanted, { config, ledger, fetcher: deps.fetcher, address: request.headers.get('cf-connecting-ip'), facts });
}

export function createWorker(deps: Deps) {
  return {
    async fetch(request: Request, env: Env, ctx?: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
      const started = deps.now();
      const facts: Partial<LogLine> = {};
      const respond = (response: Response, code: LogLine['code']): Response => {
        deps.log({ route: 'other', ...facts, status: response.status, code, duration_ms: deps.now() - started });
        return response;
      };
      const config = readConfig(env);
      const origin = request.headers.get('origin') ?? '';
      const allowed = config.origins.includes(origin);
      const headers = { 'cache-control': 'no-store', vary: 'Origin', ...(allowed ? corsHeaders(origin) : {}) };
      try {
        if (origin && !allowed) throw new ApiError('origin_not_allowed', 'This site may not use this backend.');
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: { ...headers, ...(allowed ? preflightHeaders(origin) : {}) } });
        }
        const work = route(request, env, config, deps, facts);
        // If the person closes the page, finish anyway for as long as the runtime allows, so
        // that the ledger learns the real cost instead of keeping the worst case.
        ctx?.waitUntil(work.catch(() => undefined));
        return respond(Response.json(await work, { headers }), 'ok');
      } catch (e) {
        const error = e instanceof ApiError ? e : new ApiError('upstream_failed', 'Something went wrong here.', { status: 500 });
        // The kind of failure is logged, not its message, which could carry text from outside.
        if (error !== e) facts.fault = 'unexpected';
        return respond(Response.json(error.body(), { status: error.status, headers }), error.code);
      }
    },
  };
}
