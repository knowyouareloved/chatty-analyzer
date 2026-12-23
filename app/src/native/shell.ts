// The iOS shell around the web app (native/), as far as the page needs it: what was shared into
// RUMU, saving a file, a light tap. Its other side is native/ios/App/App/ShellPlugin.swift.
//
// Inside the shell Capacitor puts `window.Capacitor` on the page before any script of ours runs;
// that object is all this uses, so the web app needs no package for it. In a browser it is not
// there, and everything here is a quiet "no": callers need no second path.

/** The part of Capacitor's bridge that is used. */
export interface Bridge {
  isNativePlatform?(): boolean;
  nativePromise(plugin: string, method: string, options?: Record<string, unknown>): Promise<unknown>;
  addListener(plugin: string, event: string, callback: () => void): { remove(): Promise<void> };
}

/** Something that was shared into RUMU and waits until `done` is called for it. */
export interface SharedItem {
  id: string;
  kind: 'file' | 'image' | 'text';
  /** The name it was shared under. */
  name: string;
  bytes: number;
  /** When, ISO in UTC. */
  at: string;
  /** Reads the content, on this device. Rejects when it is gone. */
  open(): Promise<File>;
}

/** 'closed': the person closed the sheet without choosing anything. */
export type Saved = 'saved' | 'closed' | 'failed';
export type Tap = 'light' | 'success' | 'warning';

export interface Shell {
  /** True inside the iOS app. */
  readonly native: boolean;
  /** What waits, oldest first. Never throws. */
  inbox(): Promise<SharedItem[]>;
  /** The item was stored or refused: delete it. Call it after that, not before, so that
   *  a crash in between loses nothing. */
  done(id: string): Promise<void>;
  /** Deletes everything that waits; for "delete everything". Rejects when it could not:
   *  then the rest is deleted all the same, and the person is told what is left. */
  clear(): Promise<void>;
  /** Offers a file of text through the system's share sheet: a download link does nothing in
   *  an app's web view. 'failed' in a browser. */
  save(name: string, content: Blob): Promise<Saved>;
  /** A light tap, where the phone has one. Never awaited, never throws. */
  tap(kind: Tap): void;
  /** Calls back when something was shared, also when that is what opened the app. Returns the
   *  way to stop listening. */
  onInbox(callback: () => void): () => void;
}

const PLUGIN = 'Shell';
/** The bridge carries text only, as one message each. A copy of everything can be a hundred
 *  megabytes, so it goes over in pieces and never stands in memory whole. */
export const PIECE_BYTES = 2 * 1024 * 1024;
const KINDS: readonly unknown[] = ['file', 'image', 'text'];

/** One item as the bridge gives it, or null when it is not one. */
function readItem(value: unknown, load: typeof fetch): SharedItem | null {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const { id, kind, name, bytes, at, url } = v;
  if (typeof id !== 'string' || !KINDS.includes(kind) || typeof name !== 'string' || typeof url !== 'string') return null;
  return {
    id, name, kind: kind as SharedItem['kind'], bytes: typeof bytes === 'number' ? bytes : 0, at: typeof at === 'string' ? at : '',
    async open() {
      // An address of the page's own origin, answered by the shell from the phone's disk.
      const response = await load(url);
      if (!response.ok) throw new Error('the shared item is gone');
      // A Blob, not its bytes: an export can be 256 MB, and the worker reads it by itself.
      const blob = await response.blob();
      return new File([blob], name, { type: blob.type });
    },
  };
}

export function createShell(bridge: Bridge | undefined, load: typeof fetch = (...args) => fetch(...args)): Shell {
  const native = bridge?.isNativePlatform?.() === true;
  const call = (method: string, options: Record<string, unknown> = {}): Promise<unknown> =>
    native ? (bridge as Bridge).nativePromise(PLUGIN, method, options) : Promise.resolve(undefined);
  return {
    native,
    async inbox() {
      try {
        const { items } = ((await call('inbox')) ?? {}) as { items?: unknown };
        return Array.isArray(items) ? items.flatMap((item) => readItem(item, load) ?? []) : [];
      } catch {
        return [];
      }
    },
    async done(id) {
      // If this fails the item is offered once more, and is deleted after a day in any case.
      await call('done', { id }).catch(() => undefined);
    },
    async clear() {
      await call('clear');
    },
    async save(name, content) {
      if (!native) return 'failed';
      try {
        // A piece can end in the middle of a character; the decoder keeps that for the next.
        const decoder = new TextDecoder();
        for (let at = 0; at === 0 || at < content.size; at += PIECE_BYTES) {
          const bytes = await content.slice(at, at + PIECE_BYTES).arrayBuffer();
          await call('write', { name, first: at === 0, text: decoder.decode(bytes, { stream: at + PIECE_BYTES < content.size }) });
        }
        const answer = (await call('save', { name })) as { saved?: unknown } | undefined;
        return answer?.saved === true ? 'saved' : 'closed';
      } catch {
        return 'failed';
      }
    },
    tap(kind) {
      call('tap', { kind }).catch(() => undefined);
    },
    onInbox(callback) {
      if (!native) return () => undefined;
      const listener = (bridge as Bridge).addListener(PLUGIN, 'inbox', callback);
      return () => { void listener.remove(); };
    },
  };
}

/** The shell this page runs in. */
export const shell: Shell = createShell((globalThis as { Capacitor?: Bridge }).Capacitor);
