// Promise helpers over raw IndexedDB. Nothing here knows about RUMU's data.

/** Resolve with a request's result, reject with its error. */
export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

/** Resolve when a transaction has durably completed; reject if it aborts or errors. */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

export interface OpenOptions {
  /** Called inside the versionchange transaction with the version being upgraded from. */
  upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void;
  /** Another tab wants to upgrade or delete the database; we must let go of it. */
  onVersionChange?(): void;
}

export function openDatabase(
  factory: IDBFactory,
  name: string,
  version: number,
  options: OpenOptions,
): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(name, version);
    } catch (error) {
      // Firefox private windows and locked-down WebViews can throw synchronously here.
      reject(error);
      return;
    }
    request.onupgradeneeded = (event) => {
      const tx = request.transaction;
      if (!tx) return;
      options.upgrade(request.result, event.oldVersion, tx);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        options.onVersionChange?.();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'));
    request.onblocked = () => reject(new Error('IndexedDB is held open by another tab'));
  });
}

/** Delete a whole database. Resolves true when it is gone, false if another tab blocks it. */
export function deleteDatabase(factory: IDBFactory, name: string): Promise<boolean> {
  return new Promise<boolean>((resolve, reject) => {
    const request = factory.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be deleted'));
    request.onblocked = () => resolve(false);
  });
}
