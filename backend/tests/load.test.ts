// The money under load: thousands of requests at once, over all three routes, from clients who
// do not wait, with a provider that is slow, busy, silent or cut off, a ledger that restarts,
// storage that fails, and midnight in the middle. What must hold is checked at every step, not
// only at the end. Seeded: a failure can be run again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readConfig, type Settings } from '../src/config.ts';
import { costOf } from '../src/cost.ts';
import { JOBS, type JobName } from '../src/endpoints.ts';
import type { LogLine } from '../src/log.ts';
import { createWorker } from '../src/worker.ts';
import { APP, settings } from './helpers/env.ts';
import { SAMPLES } from './helpers/jobs.ts';
import { fakeLedger } from './helpers/namespace.ts';
import { FakeStorage } from './helpers/storage.ts';

const NOON = Date.UTC(2026, 11, 22, 12);
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: NOON }); });
afterEach(() => { vi.useRealTimers(); });

/** mulberry32: small, seeded, good enough to mix events. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const soon = () => new Promise<void>((resolve) => setImmediate(resolve));
const day = () => new Date().toISOString().slice(0, 10);

interface Plan { seed: number; requests: number; clients: number; env?: Settings; storageFails?: number; midnight?: boolean; restarts?: number }

async function run({ seed, requests, clients, env = {}, storageFails = 0, midnight = false, restarts = 0 }: Plan) {
  const next = random(seed);
  const config = readConfig(settings(env));
  const storage = new FakeStorage(soon);
  const ledger = fakeLedger(storage);
  /** What the provider would write on its bill, by the day a call was made, and what the calls
   *  still open could add to it at most. */
  const bill = new Map<string, number>();
  let calls = 0;
  /** Collected, not thrown: the code under test would catch it as one more failure. */
  const broken: string[] = [];
  const within = (what: string, amount: number, limit: number) => { if (!(amount <= limit)) broken.push(`${what}: ${amount} > ${limit}`); };

  const put = storage.put.bind(storage);
  storage.put = async (key, value) => {
    if (next() < storageFails) throw new Error('storage failed');
    await put(key, value);
    // At every single step the books are inside both limits.
    if (key === 'day') within('the day', (value as { spent: number }).spent, config.budgetMicroUsd);
    if (key.startsWith('c:')) within('a client', (value as { spent: number }).spent, config.clientBudgetMicroUsd);
  };

  const fetcher = (async (_url: string, init: RequestInit) => {
    calls++;
    const today = day();
    const sent = JSON.parse(String(init.body)) as { max_tokens: number; messages: { content: unknown }[]; system: string };
    const job: JobName = Array.isArray(sent.messages[0]?.content) ? 'screenshot' : sent.max_tokens === config.jobs.narrative.maxOutputTokens ? 'narrative' : 'replies';
    // Never more than what was set aside: the output is limited, and the input is far below.
    const usage = { input_tokens: 200 + Math.floor(next() * 1000), output_tokens: Math.floor(next() * sent.max_tokens) };
    for (let i = Math.floor(next() * 12); i > 0; i--) await soon();
    const what = next();
    if (what < 0.1) return new Response('busy', { status: 529 });
    // From here on the provider has worked, and charges for it, whether or not we hear of it.
    bill.set(today, (bill.get(today) ?? 0) + costOf(usage, config));
    within('the bill', bill.get(today) ?? 0, config.budgetMicroUsd);
    if (what < 0.2) throw new TypeError('connection lost');
    if (what < 0.25) return Response.json(SAMPLES[job].message({ usage, stop_reason: 'max_tokens' }));
    return Response.json(SAMPLES[job].message({ usage }));
  }) as unknown as typeof fetch;

  const log: LogLine[] = [];
  const worker = createWorker({ fetcher, log: (line) => log.push(line), now: Date.now });
  const one = async (n: number) => {
    const { path, body } = SAMPLES[JOBS[Math.floor(next() * JOBS.length)] as JobName];
    const client = Math.floor(next() * clients);
    for (let i = Math.floor(next() * 400); i > 0; i--) await soon();
    if (midnight && n === Math.floor(requests / 2)) vi.setSystemTime(NOON + 12 * 3_600_000 + 5);
    if (restarts && n % Math.floor(requests / restarts) === 0) ledger.restart();
    const request = new Request(`https://api.example${path}`, { method: 'POST', headers: { origin: APP, 'content-type': 'application/json', 'cf-connecting-ip': `10.0.${client >> 8}.${client & 255}` }, body: JSON.stringify(body()) });
    return (await worker.fetch(request, { ...settings(env), LEDGER: ledger.namespace })).status;
  };
  const statuses = await Promise.all(Array.from({ length: requests }, (_, n) => one(n)));
  expect(broken).toEqual([]);
  const spent = (storage.data.get('day') as { spent: number } | undefined)?.spent ?? 0;
  const open = [...storage.data.keys()].filter((k) => k.startsWith('r:')).length;
  return { config, statuses, log, calls, bill, spent, open, storage };
}

describe('two thousand requests at once', () => {
  it.each([1, 2])('stay inside the day and inside each share, and the books match the bill (seed %i)', async (seed) => {
    const r = await run({ seed, requests: 2000, clients: 40, env: { DAILY_BUDGET_USD: '5' } });
    // Everybody got an answer, and it was one of the agreed ones.
    expect([200, 429, 502, 503]).toEqual(expect.arrayContaining([...new Set(r.statuses)]));
    expect(r.calls).toBeGreaterThan(50);
    expect(r.calls).toBe(r.log.filter((l) => l.upstream_status !== undefined).length);
    // Nothing is left set aside, and what we counted is the bill plus the calls whose answer
    // was lost, which are counted at their worst.
    expect(r.open).toBe(0);
    expect(r.storage.data.get('day')).toMatchObject({ held: 0 });
    const counted = r.log.reduce((sum, l) => sum + (l.cost_micro_usd ?? 0), 0);
    expect(r.spent).toBe(counted);
    expect(r.spent).toBeGreaterThanOrEqual(r.bill.get('2026-12-22') ?? 0);
  }, 60_000);

  it('one client alone cannot empty the day', async () => {
    const r = await run({ seed: 4, requests: 400, clients: 1 });
    expect(r.spent).toBeLessThanOrEqual(r.config.clientBudgetMicroUsd);
    // Nobody was told that the day is over for everybody.
    expect(r.log.map((l) => l.code)).not.toContain('budget_exhausted');
  }, 60_000);

  it('midnight in the middle: each day keeps to its own budget', async () => {
    const r = await run({ seed: 5, requests: 1200, clients: 300, midnight: true });
    expect([...r.bill.keys()]).toEqual(['2026-12-22', '2026-12-23']);
    for (const [date, cost] of r.bill) expect(cost, date).toBeLessThanOrEqual(r.config.budgetMicroUsd);
    expect(r.storage.data.get('day')).toMatchObject({ date: '2026-12-23' });
  }, 60_000);

  it('a ledger that is stopped in the middle of its work never forgets money that was spent', async () => {
    const r = await run({ seed: 6, requests: 1200, clients: 300, restarts: 60, env: { DAILY_BUDGET_USD: '5' } });
    expect(r.log.some((l) => l.fault !== undefined)).toBe(true);
    expect(r.spent).toBeGreaterThanOrEqual(r.bill.get('2026-12-22') ?? 0);
  }, 60_000);

  it('storage that fails now and then makes us count too much, never too little', async () => {
    const r = await run({ seed: 7, requests: 1200, clients: 300, storageFails: 0.05, env: { DAILY_BUDGET_USD: '5' } });
    expect(r.log.filter((l) => l.fault === 'ledger').length).toBeGreaterThan(0);
    expect(r.log.filter((l) => l.fault === 'settle').length).toBeGreaterThan(0);
    expect(r.spent).toBeGreaterThanOrEqual(r.bill.get('2026-12-22') ?? 0);
  }, 60_000);
});
