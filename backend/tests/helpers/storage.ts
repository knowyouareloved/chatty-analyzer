// A Durable Object's storage, as far as the ledger uses it: values are copied in and out, as
// the real one does, and everything written is kept in `written` for the privacy test.
import type { LedgerStorage } from '../../src/ledger.ts';

export class FakeStorage {
  readonly data = new Map<string, unknown>();
  readonly written: string[] = [];
  alarm: number | null = null;
  /** Lets other work run between two storage steps, so that missing locking shows in a test. */
  private readonly tick: () => Promise<void>;

  constructor(tick: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 0))) {
    this.tick = tick;
  }

  async get(key: string): Promise<unknown> {
    await this.tick();
    return structuredClone(this.data.get(key));
  }
  async put(key: string, value: unknown): Promise<void> {
    await this.tick();
    this.written.push(`${key} ${JSON.stringify(value)}`);
    this.data.set(key, structuredClone(value));
  }
  async delete(key: string): Promise<boolean> {
    await this.tick();
    return this.data.delete(key);
  }
  async deleteAll(): Promise<void> {
    await this.tick();
    this.data.clear();
    this.alarm = null;
  }
  async setAlarm(at: number | Date): Promise<void> {
    await this.tick();
    this.alarm = Number(at);
  }

  asStorage(): LedgerStorage {
    return this as unknown as LedgerStorage;
  }
}
