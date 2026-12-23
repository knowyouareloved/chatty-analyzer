// The one thing the backend remembers: how much was spent today and how often each (hashed)
// client asked. One Durable Object holds it, because its storage is consistent: two requests
// at the same moment cannot both take the last of the budget, which a KV counter would allow.
//
// Storage, all of it: "day" { date, salt, spent, held } ·
// "c:<hash>" { hour, inHour, inDay, spent, held } ·
// "r:<random id>" { client, amount } set aside for a call that has not reported back.
// `spent` is what counts against a limit; `held` is the part of it that is only set aside.
// Everything is deleted when the UTC day ends, by an alarm if nobody asks.
import { clientHash } from './client.ts';
import type { JobName } from './endpoints.ts';
import type { Scope } from './errors.ts';

export interface AdmitRequest {
  /** What is asked for. Each job has its own count per client; the budget is one for all. */
  job: JobName;
  /** From networkOf(). Hashed here, never stored. */
  network: string;
  perHour: number;
  perDay: number;
  /** Millionths of a dollar: the most this call can cost, and the most a day may cost. */
  worst: number;
  budget: number;
  /** The part of the day's budget one client may take, so that nobody can empty it alone. */
  clientBudget: number;
}
export type AdmitAnswer =
  | { ok: true; id: string }
  | { ok: false; reason: 'rate_limited'; scope: Scope; retryAfterS: number }
  | { ok: false; reason: 'budget_exhausted'; retryAfterS: number }
  /** There is money, but it is set aside for calls that are still running. */
  | { ok: false; reason: 'busy'; retryAfterS: number };

interface Money { spent: number; held: number }
interface Day extends Money { date: string; salt: string }
type Counts = Partial<Record<JobName, number>>;
interface Client extends Money { hour: number; inHour: Counts; inDay: Counts }
interface SetAside { client: string; amount: number }

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** When to try again while others' calls are still running: most take a few seconds. */
const BUSY_S = 15;

const hold = ({ spent, held }: Money, amount: number): Money => ({ spent: spent + amount, held: held + amount });
const release = ({ spent, held }: Money, amount: number, cost: number): Money => ({ spent: spent - amount + cost, held: held - amount });

/** The parts of a Durable Object's storage that are used. */
export type LedgerStorage = Pick<DurableObjectStorage, 'get' | 'put' | 'delete' | 'deleteAll' | 'setAlarm'>;

export class LedgerBook {
  private readonly storage: LedgerStorage;
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(storage: LedgerStorage, now: () => number = Date.now) {
    this.storage = storage;
    this.now = now;
  }

  /** May this client ask for this now? When the answer is yes, the request is counted
   *  and the most it can cost is taken from today's budget until settle() says what it did. */
  admit(ask: AdmitRequest): Promise<AdmitAnswer> {
    return this.oneAtATime(async () => {
      const now = this.now();
      const day = await this.today(now);
      const key = `c:${await clientHash(ask.network, day.salt)}`;
      const hour = Math.floor(now / HOUR_MS);
      const seen = (await this.storage.get<Client>(key)) ?? { hour, inHour: {}, inDay: {}, spent: 0, held: 0 };
      const hourly = seen.hour === hour ? seen.inHour : {};
      const inHour = hourly[ask.job] ?? 0;
      const inDay = seen.inDay[ask.job] ?? 0;
      if (inDay >= ask.perDay) return { ok: false, reason: 'rate_limited', scope: 'day', retryAfterS: secondsLeft(now, DAY_MS) };
      if (inHour >= ask.perHour) return { ok: false, reason: 'rate_limited', scope: 'hour', retryAfterS: secondsLeft(now, HOUR_MS) };
      // A broken number makes this false, and so refuses instead of allowing.
      const fits = (used: number, limit: number) => used + ask.worst <= limit;
      if (!fits(seen.spent - seen.held, ask.clientBudget)) return { ok: false, reason: 'rate_limited', scope: 'day', retryAfterS: secondsLeft(now, DAY_MS) };
      if (!fits(day.spent - day.held, ask.budget)) return { ok: false, reason: 'budget_exhausted', retryAfterS: secondsLeft(now, DAY_MS) };
      if (!fits(seen.spent, ask.clientBudget) || !fits(day.spent, ask.budget)) return { ok: false, reason: 'busy', retryAfterS: BUSY_S };
      const id = crypto.randomUUID();
      await this.storage.put<Day>('day', { ...day, ...hold(day, ask.worst) });
      await this.storage.put<SetAside>(`r:${id}`, { client: key, amount: ask.worst });
      await this.storage.put<Client>(key, { hour, inHour: { ...hourly, [ask.job]: inHour + 1 }, inDay: { ...seen.inDay, [ask.job]: inDay + 1 }, ...hold(seen, ask.worst) });
      return { ok: true, id };
    });
  }

  /** Replaces what was set aside for a call by what it really cost. A call that never reports
   *  back stays counted at its worst: the budget can be reached early, never exceeded unseen.
   *  Settling twice, or after the day has ended, changes nothing. */
  settle(id: string, cost: number): Promise<void> {
    return this.oneAtATime(async () => {
      const day = await this.today(this.now());
      const setAside = await this.storage.get<SetAside>(`r:${id}`);
      if (!setAside) return;
      const client = await this.storage.get<Client>(setAside.client);
      await this.storage.delete(`r:${id}`);
      await this.storage.put<Day>('day', { ...day, ...release(day, setAside.amount, cost) });
      if (client) await this.storage.put<Client>(setAside.client, { ...client, ...release(client, setAside.amount, cost) });
    });
  }

  /** The record of the current UTC day. The first request of a new day deletes the old one,
   *  its salt and every client in it. */
  private async today(now: number): Promise<Day> {
    const date = new Date(now).toISOString().slice(0, 10);
    const known = await this.storage.get<Day>('day');
    if (known?.date === date) return known;
    await this.storage.deleteAll();
    const day: Day = { date, salt: crypto.randomUUID(), spent: 0, held: 0 };
    await this.storage.put('day', day);
    // After deleteAll, which may also remove an alarm.
    await this.storage.setAlarm((Math.floor(now / DAY_MS) + 1) * DAY_MS);
    return day;
  }

  /** At the end of the day: forget it, also when no request comes to trigger that. */
  forget(): Promise<void> {
    return this.oneAtATime(async () => {
      const day = await this.storage.get<Day>('day');
      // An alarm that comes late must not delete the day that has already begun.
      if (day && day.date !== new Date(this.now()).toISOString().slice(0, 10)) await this.storage.deleteAll();
    });
  }

  /** Runs one operation after another, so that no step of one falls between two of another. */
  private oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work, work);
    this.queue = result.catch(() => undefined);
    return result;
  }
}

/** Whole seconds until the current hour or UTC day ends, at least one. */
const secondsLeft = (now: number, period: number): number => Math.max(1, Math.ceil((period - (now % period)) / 1000));

/** The Durable Object around the book. Plain fetch instead of an RPC class, so that this file
 *  needs nothing from Cloudflare's own modules and runs in Node as it is. */
export class Ledger {
  private readonly book: LedgerBook;

  constructor(state: Pick<DurableObjectState, 'storage'>) {
    this.book = new LedgerBook(state.storage);
  }

  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/admit') return Response.json(await this.book.admit(await request.json<AdmitRequest>()));
    if (pathname === '/settle') {
      const { id, cost } = await request.json<{ id: string; cost: number }>();
      await this.book.settle(id, cost);
      return Response.json({ ok: true });
    }
    return new Response(null, { status: 404 });
  }

  alarm(): Promise<void> {
    return this.book.forget();
  }
}

/** The Worker's side: every request goes to the one ledger. Throws when it cannot be reached,
 *  and the caller then spends nothing. */
export class LedgerClient {
  private readonly namespace: Pick<DurableObjectNamespace, 'idFromName' | 'get'>;

  constructor(namespace: Pick<DurableObjectNamespace, 'idFromName' | 'get'>) {
    this.namespace = namespace;
  }

  admit(ask: AdmitRequest): Promise<AdmitAnswer> {
    return this.call<AdmitAnswer>('/admit', ask);
  }

  async settle(id: string, cost: number): Promise<void> {
    await this.call('/settle', { id, cost });
  }

  private async call<T>(path: string, body: unknown): Promise<T> {
    const stub = this.namespace.get(this.namespace.idFromName('ledger'));
    const res = await stub.fetch(`https://ledger${path}`, { method: 'POST', body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`ledger answered ${res.status}`);
    return res.json<T>();
  }
}
