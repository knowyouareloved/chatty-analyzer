import { deleteDatabase, openDatabase, transactionDone } from './idb';
import { DB_NAME, DB_VERSION, upgrade, type StoreName } from './schema';

/** Thrown when the browser gives us no usable IndexedDB (some private modes, old WebViews). */
export class StorageUnavailable extends Error {
  constructor(cause: unknown) {
    super('On-device storage is not available in this browser.', { cause });
    this.name = 'StorageUnavailable';
  }
}

/** Thrown when something was to be kept with a chat that is not stored (any more): it was
 *  deleted, here or in another tab, while the work for it was still going on. */
export class ChatMissing extends Error {
  constructor() {
    super('The chat is no longer stored on this device.');
    this.name = 'ChatMissing';
  }
}

/**
 * A lazily opened connection to RUMU's database. It reopens itself after it has been closed
 * (by `close()` or by this tab's own delete-everything), but not after another tab took it away.
 */
export class Connection {
  private opening: Promise<IDBDatabase> | null = null;
  /** Another tab deleted everything or runs a newer version, and this page is about to start again. */
  private over = false;

  constructor(
    private readonly factory: IDBFactory,
    readonly name: string = DB_NAME,
    /** Called when another tab deleted or upgraded the database under this one. */
    private readonly onChangedElsewhere?: () => void,
  ) {}

  private open(): Promise<IDBDatabase> {
    // A page goes on for a moment after it was told to reload. What it still wanted to write is
    // part of what was deleted, and opening the database would make a new one for it.
    if (this.over) return Promise.reject(new StorageUnavailable('changed in another tab'));
    this.opening ??= openDatabase(this.factory, this.name, DB_VERSION, {
      upgrade,
      onVersionChange: () => {
        this.opening = null;
        if (!this.onChangedElsewhere) return;
        this.over = true;
        this.onChangedElsewhere();
      },
    }).catch((error: unknown) => {
      this.opening = null;
      throw new StorageUnavailable(error);
    });
    return this.opening;
  }

  /**
   * Run `work` in one transaction and resolve with its result once the transaction has
   * committed. `work` must issue its requests without awaiting anything that is not an
   * IndexedDB request, or the transaction would auto-commit under it.
   */
  async run<T>(
    stores: StoreName | readonly StoreName[],
    mode: IDBTransactionMode,
    work: (tx: IDBTransaction) => T | Promise<T>,
  ): Promise<T> {
    const names = typeof stores === 'string' ? [stores] : [...stores];
    let db = await this.open();
    let tx: IDBTransaction;
    try {
      tx = db.transaction(names, mode);
    } catch {
      // The connection was closed under us (another tab upgraded); reopen once.
      this.opening = null;
      db = await this.open();
      tx = db.transaction(names, mode);
    }
    const done = transactionDone(tx);
    let result: T;
    try {
      result = await work(tx);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // Already finished or aborted.
      }
      await done.catch(() => undefined);
      throw error;
    }
    await done;
    return result;
  }

  async close(): Promise<void> {
    const opening = this.opening;
    this.opening = null;
    if (!opening) return;
    try {
      (await opening).close();
    } catch {
      // Never opened; nothing to close.
    }
  }

  /** Close and remove the whole database. False if another tab is holding it open. */
  async destroy(): Promise<boolean> {
    await this.close();
    return deleteDatabase(this.factory, this.name);
  }
}
