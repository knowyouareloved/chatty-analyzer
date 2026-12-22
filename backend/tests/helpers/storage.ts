// A Durable Object's storage, as far as the ledger uses it: values are copied in and out, as
// the real one does, and everything written is kept in `written` for the privacy test.
import type { LedgerStorage } from '../../src/ledger.ts';

export class FakeStorage {
  readonly data = new Map<string, unknown>();
  readonly written: string[] = [];
  alarm: number | null = null;

  async get(key: string): Promise<unknown> {
    await tick();
    return structuredClone(this.data.get(key));
  }
  async put(key: string, value: unknown): Promise<void> {
    await tick();
    this.written.push(`${key} ${JSON.stringify(value)}`);
    this.data.set(key, structuredClone(value));
  }
  async delete(key: string): Promise<boolean> {
    await tick();
    return this.data.delete(key);
  }
  async deleteAll(): Promise<void> {
    await tick();
    this.data.clear();
    this.alarm = null;
  }
  async setAlarm(at: number | Date): Promise<void> {
    await tick();
    this.alarm = Number(at);
  }

  asStorage(): LedgerStorage {
    return this as unknown as LedgerStorage;
  }
}

/** Lets other work run between two storage steps, so that missing locking shows in a test. */
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
