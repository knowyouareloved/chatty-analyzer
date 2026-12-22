// A narrator that asks a RUMU backend (the Worker, or backend/dev-server.mjs) over HTTP:
// POST {api}/v1/narrative with the request as the body, exactly as the app does.
import type { Narrator } from './fake';

export interface HttpNarratorOptions {
  /** Sent as the `x-rumu-mode` header: the dev server's switch for its faulty modes. */
  mode?: string;
  /** Sent as the `Origin` header. The Worker refuses a POST without one (only the app may
   *  ask), so a run against a deployment presents an origin from its ALLOWED_ORIGINS. */
  origin?: string;
  /** Give up after this many milliseconds (default 120,000). */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** The backend's answer is `{ v, narrative, model, usage }`; the narrator gives back
 *  `narrative`, unchecked. Anything else (an error code, a body that is not JSON, a timeout)
 *  is thrown, and the runner records it as a failure of the narrator. */
export function httpNarrator(api: string, opts: HttpNarratorOptions = {}): Narrator {
  const url = `${api.replace(/\/+$/, '')}/v1/narrative`;
  const send = opts.fetch ?? fetch;
  return async (request) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (opts.mode) headers['x-rumu-mode'] = opts.mode;
    if (opts.origin) headers.origin = opts.origin;
    const response = await send(url, { method: 'POST', headers, body: JSON.stringify(request), signal: AbortSignal.timeout(opts.timeoutMs ?? 120_000) });
    const text = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(`HTTP ${response.status}: the body is not JSON`);
    }
    const b = body as { narrative?: unknown; error?: { code?: unknown } } | null;
    if (!response.ok || b === null || typeof b !== 'object' || !('narrative' in b)) {
      throw new Error(`HTTP ${response.status}: ${typeof b?.error?.code === 'string' ? b.error.code : 'no narrative in the answer'}`);
    }
    return b.narrative;
  };
}
