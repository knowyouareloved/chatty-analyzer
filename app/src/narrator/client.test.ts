// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createNarrator, NarratorError, narratorBase, NarratorStopped, SERVER_ERROR_CODES, SHORT_TIMEOUT_MS, WRITE_TIMEOUT_MS } from './client';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function recorder(answer: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer(url, init);
  };
  return { calls, fetchFn };
}

describe('narratorBase', () => {
  it('is null when nothing is configured', () => {
    expect(narratorBase(undefined)).toBeNull();
    expect(narratorBase('')).toBeNull();
    expect(narratorBase('   ')).toBeNull();
  });

  it('drops a trailing slash and keeps a path', () => {
    expect(narratorBase('https://api.rumu.example/')).toBe('https://api.rumu.example');
    expect(narratorBase('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787');
    expect(narratorBase(' https://example.org/rumu// ')).toBe('https://example.org/rumu');
  });

  it('treats anything that is not a plain http(s) address as not configured', () => {
    expect(narratorBase('not a url')).toBeNull();
    expect(narratorBase('ftp://example.org')).toBeNull();
    expect(narratorBase('javascript:alert(1)')).toBeNull();
    expect(narratorBase('https://user:pw@example.org')).toBeNull();
    expect(narratorBase('https://example.org/?key=1')).toBeNull();
    expect(narratorBase('https://example.org/#x')).toBeNull();
    expect(narratorBase('https://*.example.org')).toBeNull();
    expect(narratorBase('http://[::1]:8787')).toBe('http://[::1]:8787');
  });
});

describe('health', () => {
  it('asks GET /v1/health with no body and nothing that identifies the user', async () => {
    const { calls, fetchFn } = recorder(() => json(200, { ok: true, v: 1 }));
    const narrator = createNarrator('https://api.example', fetchFn);
    expect(await narrator.health()).toEqual({ narrative: true, replies: false, screenshot: false });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.example/v1/health');
    const { method, body, credentials, referrerPolicy, cache, headers } = calls[0]!.init;
    expect({ method, body, credentials, referrerPolicy, cache, headers }).toEqual({
      method: 'GET',
      body: undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: undefined,
    });
  });

  it('offers what the backend lists, and only a plain true counts', async () => {
    const ask = (features: unknown) => createNarrator('https://a.example', recorder(() => json(200, { ok: true, v: 1, features })).fetchFn).health();
    expect(await ask({ narrative: true, replies: true, screenshot: true })).toEqual({ narrative: true, replies: true, screenshot: true });
    expect(await ask({ narrative: false, replies: true })).toEqual({ narrative: false, replies: true, screenshot: false });
    expect(await ask({ narrative: 'yes', replies: 1, screenshot: 'no' })).toEqual({ narrative: false, replies: false, screenshot: false });
  });

  it('is null, never an exception, when the backend is down, wrong or unreachable', async () => {
    expect(await createNarrator('https://a.example', recorder(() => json(503, { error: {} })).fetchFn).health()).toBeNull();
    expect(await createNarrator('https://a.example', recorder(() => json(200, { ok: false })).fetchFn).health()).toBeNull();
    expect(await createNarrator('https://a.example', recorder(() => new Response('<html>', { status: 200 })).fetchFn).health()).toBeNull();
    const failing = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await createNarrator('https://a.example', failing).health()).toBeNull();
  });
});

describe('write', () => {
  const body = '{"v":1,"lang":"en","names":{"you":"You","them":"Them"},"stats":{},"excerpts":[]}';

  it('POSTs the previewed text unchanged, as JSON, once', async () => {
    const { calls, fetchFn } = recorder(() => json(200, { v: 1, narrative: { v: 1 }, model: 'm', usage: { input_tokens: 1, output_tokens: 2 } }));
    const reply = await createNarrator('https://api.example/base', fetchFn).write(body);
    expect(reply).toEqual({ narrative: { v: 1 }, model: 'm' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.example/base/v1/narrative');
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.init.body).toBe(body);
    expect(calls[0]!.init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(calls[0]!.init.credentials).toBe('omit');
    expect(calls[0]!.init.referrerPolicy).toBe('no-referrer');
  });

  it.each(SERVER_ERROR_CODES)('reports the backend error %s by its code', async (code) => {
    const { fetchFn } = recorder(() => json(code === 'rate_limited' ? 429 : 400, { error: { code, message: 'text the app never shows' } }));
    await expect(createNarrator('https://a.example', fetchFn).write(body)).rejects.toMatchObject({ name: 'NarratorError', code });
  });

  it('carries the wait the backend asks for, rounded up to whole seconds', async () => {
    const { fetchFn } = recorder(() => json(429, { error: { code: 'rate_limited', message: '', retry_after_s: 59.2 } }));
    const error = await createNarrator('https://a.example', fetchFn).write(body).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NarratorError);
    expect((error as NarratorError).retryAfterS).toBe(60);
  });

  it('carries whether the hour or the day is used up, and nothing it does not know', async () => {
    const ask = (scope: unknown) =>
      createNarrator('https://a.example', recorder(() => json(429, { error: { code: 'rate_limited', scope } })).fetchFn)
        .write(body)
        .catch((e: unknown) => (e as NarratorError).scope);
    expect(await ask('day')).toBe('day');
    expect(await ask('hour')).toBe('hour');
    expect(await ask('century')).toBeUndefined();
  });

  it('calls an error it cannot read unreadable, whatever the status', async () => {
    for (const response of [
      () => json(500, { error: { code: 'made_up' } }),
      () => new Response('Bad gateway', { status: 502 }),
      () => new Response('{"v":1,"narrative":{"v', { status: 200 }),
      () => json(200, { v: 2, narrative: {} }),
      () => json(200, { v: 1 }),
      () => json(200, null),
    ]) {
      await expect(createNarrator('https://a.example', recorder(response).fetchFn).write(body)).rejects.toMatchObject({ code: 'unreadable' });
    }
  });

  it('reports a request that got no answer as a network error', async () => {
    const failing = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(createNarrator('https://a.example', failing).write(body)).rejects.toMatchObject({ code: 'network' });
  });

  it('gives up after the time limit', async () => {
    vi.useFakeTimers();
    try {
      const hanging = (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      const pending = createNarrator('https://a.example', hanging).write(body).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1);
      expect(await Promise.race([pending, Promise.resolve('waiting')])).toBe('waiting');
      await vi.advanceTimersByTimeAsync(1);
      expect(await pending).toMatchObject({ code: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('also gives up when the headers came and the body never does', async () => {
    // A server (or a proxy on the way) that answers 200 and then goes silent.
    vi.useFakeTimers();
    try {
      const stalled = async (_url: string, init: RequestInit) => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            init.signal!.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
          },
        });
        return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
      const pending = createNarrator('https://a.example', stalled).write(body).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS + 1);
      expect(await Promise.race([pending, Promise.resolve('still waiting')])).toMatchObject({ code: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops while the body is still arriving, when the user stops it then', async () => {
    const stalled = async (_url: string, init: RequestInit) =>
      new Response(new ReadableStream<Uint8Array>({ start(c) { init.signal!.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError'))); } }), { status: 200 });
    const stop = new AbortController();
    const pending = createNarrator('https://a.example', stalled).write(body, stop.signal);
    await new Promise((r) => setTimeout(r, 5));
    stop.abort();
    await expect(pending).rejects.toBeInstanceOf(NarratorStopped);
  });

  it('stops when the user stops it, and says so rather than calling it an error', async () => {
    const hanging = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    const stop = new AbortController();
    const pending = createNarrator('https://a.example', hanging).write(body, stop.signal);
    stop.abort();
    await expect(pending).rejects.toBeInstanceOf(NarratorStopped);
  });

  it('does not even start when it was stopped before', async () => {
    const { calls, fetchFn } = recorder(() => json(200, { v: 1, narrative: {} }));
    const stop = new AbortController();
    stop.abort();
    await expect(createNarrator('https://a.example', fetchFn).write(body, stop.signal)).rejects.toBeInstanceOf(NarratorStopped);
    expect(calls).toHaveLength(0);
  });
});

describe('replies and readScreenshot', () => {
  const body = '{"v":1}';

  it('POST the text unchanged to their own routes and return the unchecked part', async () => {
    const r = recorder(() => json(200, { v: 1, replies: { options: 'anything' }, model: 'm' }));
    expect(await createNarrator('https://a.example', r.fetchFn).replies(body)).toEqual({ replies: { options: 'anything' }, model: 'm' });
    const s = recorder(() => json(200, { v: 1, reading: { v: 1, messages: [] }, model: 'm' }));
    expect(await createNarrator('https://a.example', s.fetchFn).readScreenshot(body)).toEqual({ reading: { v: 1, messages: [] } });
    expect([...r.calls, ...s.calls].map((c) => [c.init.method, c.url, c.init.body, c.init.credentials, c.init.referrerPolicy])).toEqual([
      ['POST', 'https://a.example/v1/replies', body, 'omit', 'no-referrer'],
      ['POST', 'https://a.example/v1/read-screenshot', body, 'omit', 'no-referrer'],
    ]);
  });

  it('call an answer of another route unreadable, and pass error codes on', async () => {
    const wrong = createNarrator('https://a.example', recorder(() => json(200, { v: 1, narrative: {} })).fetchFn);
    await expect(wrong.replies(body)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(wrong.readScreenshot(body)).rejects.toMatchObject({ code: 'unreadable' });
    const busy = createNarrator('https://a.example', recorder(() => json(429, { error: { code: 'rate_limited', retry_after_s: 30 } })).fetchFn);
    await expect(busy.replies(body)).rejects.toMatchObject({ code: 'rate_limited', retryAfterS: 30 });
  });

  it('give up sooner than the long report does, also when only the headers came', async () => {
    vi.useFakeTimers();
    try {
      const stalled = async (_url: string, init: RequestInit) =>
        new Response(new ReadableStream<Uint8Array>({ start(c) { init.signal!.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError'))); } }), { status: 200 });
      const pending = createNarrator('https://a.example', stalled).replies(body).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS + 1);
      expect(await Promise.race([pending, Promise.resolve('still waiting')])).toMatchObject({ code: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });
});
