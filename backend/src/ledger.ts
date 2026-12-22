// The one thing the backend remembers: how much was spent today and how often each (hashed)
// client asked. One Durable Object holds it, because its storage is consistent: two requests
// at the same moment cannot both take the last of the budget, which a KV counter would allow.
//
// Storage, all of it: "day" { date, salt, spent } · "c:<hash>" { hour, inHour, inDay }.
// Everything is deleted when the UTC day ends.
import { clientHash } from './client.ts';

export interface AdmitRequest {
  /** From networkOf(). Hashed here, never stored. */
  network: string;
  perHour: number;
  perDay: number;
}
export type AdmitAnswer = { ok: true } | { ok: false; reason: 'rate_limited'; retryAfterS: number };

interface Day { date: string; salt: string; spent: number }
interface Client { hour: number; inHour: number; inDay: number }

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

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

  /** May this client ask for a narrative now? Counts the request when the answer is yes. */
  admit(ask: AdmitRequest): Promise<AdmitAnswer> {
    return this.oneAtATime(async () => {
      const now = this.now();
      const day = await this.today(now);
      const key = `c:${await clientHash(ask.network, day.salt)}`;
      const hour = Math.floor(now / HOUR_MS);
      const seen = (await this.storage.get<Client>(key)) ?? { hour, inHour: 0, inDay: 0 };
      const inHour = seen.hour === hour ? seen.inHour : 0;
      if (seen.inDay >= ask.perDay) return { ok: false, reason: 'rate_limited', retryAfterS: secondsLeft(now, DAY_MS) };
      if (inHour >= ask.perHour) return { ok: false, reason: 'rate_limited', retryAfterS: secondsLeft(now, HOUR_MS) };
      await this.storage.put<Client>(key, { hour, inHour: inHour + 1, inDay: seen.inDay + 1 });
      return { ok: true };
    });
  }

  /** The record of the current UTC day. The first request of a new day deletes the old one,
   *  its salt and every client in it. */
  private async today(now: number): Promise<Day> {
    const date = new Date(now).toISOString().slice(0, 10);
    const known = await this.storage.get<Day>('day');
    if (known?.date === date) return known;
    await this.storage.deleteAll();
    const day: Day = { date, salt: crypto.randomUUID(), spent: 0 };
    await this.storage.put('day', day);
    return day;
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
