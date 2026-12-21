// The Worker's request handler. Everything it touches outside itself (the network, the clock,
// the log) is passed in, so that every path can be tested in plain Node.
import { readJsonBody } from './body.ts';
import { readConfig, type Config, type Settings } from './config.ts';
import type { NarrativeRequest } from './contract.ts';
import { corsHeaders, preflightHeaders } from './cors.ts';
import { ApiError } from './errors.ts';
import { LIMITS, validateRequest } from './validate.ts';

export type Env = Settings;

export interface NarrativeAnswer {
  v: 1;
  /** What the model wrote, as JSON. NOT checked here: the device checks it before showing it. */
  narrative: unknown;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface Deps {
  narrate(request: NarrativeRequest, config: Config): Promise<NarrativeAnswer>;
}

/** Why no narrative can be written right now, whoever asks; null when one can. */
function unavailable(config: Config): ApiError | null {
  if (!config.enabled) return new ApiError('upstream_failed', 'The narrative is switched off.', { status: 503 });
  if (config.missing.length > 0) return new ApiError('upstream_failed', 'The backend is not set up yet.', { status: 503 });
  if (config.unpriced.length > 0) return new ApiError('budget_exhausted', 'No spending is allowed yet.');
  return null;
}

async function route(request: Request, config: Config, deps: Deps): Promise<unknown> {
  const { pathname } = new URL(request.url);
  const down = unavailable(config);
  if (pathname === '/v1/health') {
    if (request.method !== 'GET') throw new ApiError('bad_request', 'Use GET here.', { status: 405 });
    if (down) throw down;
    return { ok: true, v: 1 };
  }
  if (pathname !== '/v1/narrative') throw new ApiError('bad_request', 'There is nothing at this address.', { status: 404 });
  if (request.method !== 'POST') throw new ApiError('bad_request', 'Use POST here.', { status: 405 });
  if (!request.headers.get('origin')) throw new ApiError('origin_not_allowed', 'Only the app may ask for a narrative.');
  if (down) throw down;
  const { value } = await readJsonBody(request, LIMITS.bodyBytes);
  return deps.narrate(validateRequest(value), config);
}

export function createWorker(deps: Deps) {
  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      const config = readConfig(env);
      const origin = request.headers.get('origin') ?? '';
      const allowed = config.origins.includes(origin);
      const headers = { 'cache-control': 'no-store', vary: 'Origin', ...(allowed ? corsHeaders(origin) : {}) };
      try {
        if (origin && !allowed) throw new ApiError('origin_not_allowed', 'This site may not use this backend.');
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, ...(allowed ? preflightHeaders(origin) : {}) } });
        return Response.json(await route(request, config, deps), { headers });
      } catch (e) {
        const error = e instanceof ApiError ? e : new ApiError('upstream_failed', 'Something went wrong here.', { status: 500 });
        return Response.json(error.body(), { status: error.status, headers });
      }
    },
  };
}
