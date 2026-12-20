// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

// The service worker is a plain script; here it runs inside a fake worker scope so its rules
// can be checked: shell only, same origin only, GET only, and no take-over without consent.

const SCOPE = 'https://example.test/rumu/';
const template = readFileSync(resolve(process.cwd(), 'src/pwa/sw.template.js'), 'utf8');

function boot(shell = ['index.html', 'assets/app-abc.js', 'sample_chat.txt'], version = 'v1', stores: Record<string, Map<string, string>> = {}) {
  const listeners: Record<string, (event: never) => void> = {};
  const fetched: string[] = [];
  const caches = {
    open: vi.fn(async (name: string) => {
      const store = (stores[name] ??= new Map<string, string>());
      return {
        addAll: async (requests: { url: string }[]) => {
          for (const r of requests) store.set(r.url, `cached:${r.url}`);
        },
        match: async (url: string) => store.get(url),
        put: vi.fn(),
      };
    }),
    keys: async () => Object.keys(stores),
    delete: async (name: string) => delete stores[name],
  };
  const self = {
    registration: { scope: SCOPE },
    location: { origin: 'https://example.test' },
    clients: { claim: vi.fn(async () => undefined) },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, fn: (event: never) => void) => {
      listeners[type] = fn;
    },
  };
  const fetch = vi.fn(async (request: { url: string }) => {
    fetched.push(request.url);
    return `network:${request.url}`;
  });
  class FakeRequest {
    constructor(
      readonly url: string,
      readonly init?: unknown,
    ) {}
  }
  const source = template.replace('__VERSION__', version).replace('/* __SHELL__ */ []', JSON.stringify(shell));
  runInNewContext(source, { self, caches, fetch, URL, Request: FakeRequest, Promise, Set });

  async function dispatch(type: 'install' | 'activate') {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]!({ waitUntil: (p: Promise<unknown>) => (done = p) } as never);
    await done;
  }
  /** Returns what the worker answered with, or undefined if it left the request alone. */
  async function request(url: string, init: { method?: string; mode?: string } = {}) {
    let answer: Promise<unknown> | undefined;
    listeners.fetch!({
      request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
      respondWith: (p: Promise<unknown>) => (answer = p),
    } as never);
    return answer === undefined ? undefined : await answer;
  }
  return { self, caches, stores, fetched, listeners, dispatch, request };
}

describe('service worker', () => {
  it('caches exactly the shell on install, under the scope it was served from', async () => {
    const sw = boot();
    await sw.dispatch('install');
    expect([...sw.stores['rumu-shell-v1']!.keys()]).toEqual([
      `${SCOPE}index.html`,
      `${SCOPE}assets/app-abc.js`,
      `${SCOPE}sample_chat.txt`,
    ]);
  });

  it('does not take over by itself: it waits until the page says so', async () => {
    const sw = boot();
    await sw.dispatch('install');
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    sw.listeners.message!({ data: 'something-else' } as never);
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    sw.listeners.message!({ data: 'skip-waiting' } as never);
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('removes older shell caches on activate and leaves other caches alone', async () => {
    const sw = boot(undefined, 'v2', { 'rumu-shell-v1': new Map(), 'someone-else': new Map() });
    await sw.dispatch('install');
    await sw.dispatch('activate');
    expect(Object.keys(sw.stores).sort()).toEqual(['rumu-shell-v2', 'someone-else']);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('answers a shell file from the cache with no network', async () => {
    const sw = boot();
    await sw.dispatch('install');
    expect(await sw.request(`${SCOPE}assets/app-abc.js`)).toBe(`cached:${SCOPE}assets/app-abc.js`);
    expect(sw.fetched).toEqual([]);
  });

  it('answers any navigation inside the app with the cached page', async () => {
    const sw = boot();
    await sw.dispatch('install');
    expect(await sw.request(`${SCOPE}`, { mode: 'navigate' })).toBe(`cached:${SCOPE}index.html`);
    expect(await sw.request(`${SCOPE}?source=pwa`, { mode: 'navigate' })).toBe(`cached:${SCOPE}index.html`);
  });

  it('falls back to the network when the cache has been cleared', async () => {
    const sw = boot();
    expect(await sw.request(`${SCOPE}assets/app-abc.js`)).toBe(`network:${SCOPE}assets/app-abc.js`);
  });

  it('leaves everything that is not the shell alone, and never stores it', async () => {
    const sw = boot();
    await sw.dispatch('install');
    const before = sw.stores['rumu-shell-v1']!.size;
    expect(await sw.request(`${SCOPE}api/anything`)).toBeUndefined();
    expect(await sw.request('https://example.test/other-app/index.html')).toBeUndefined();
    expect(await sw.request('https://elsewhere.test/tracker.js')).toBeUndefined();
    expect(await sw.request(`${SCOPE}index.html`, { method: 'POST' })).toBeUndefined();
    expect(sw.stores['rumu-shell-v1']!.size).toBe(before);
  });

  it('has no code path that writes a response into a cache after install', () => {
    expect(template).not.toMatch(/\.put\(/);
    expect(template.match(/addAll/g)).toHaveLength(1);
    expect(template).not.toMatch(/indexedDB|postMessage\(|sendBeacon|XMLHttpRequest/);
  });
});
