import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { browserLanguages, pickLanguage } from './i18n';
import { useServices } from './services';
import type { ChatRecord, Language, Settings } from './storage';

/** What the app knows about this device's state: settings and the list of stored chats. */
export interface Session {
  settings: Settings;
  chats: readonly ChatRecord[];
  /** The interface language: the user's choice, or else the browser's. */
  lang: Language;
  setSetting<K extends keyof Settings>(name: K, value: Settings[K]): Promise<void>;
  /** Re-read the chat list after an import, an update or a delete. */
  refreshChats(): Promise<readonly ChatRecord[]>;
  /** Forget everything in memory after delete-everything has emptied storage. `left`: what other
   *  apps shared into RUMU could not be deleted, and is still on the phone. */
  reset(left?: 'shared'): void;
  /** Set right after delete-everything, so that the next screen can say what happened. */
  justDeleted: false | 'everything' | 'all but shared';
}

export type Boot =
  | { state: 'loading' }
  | { state: 'ready'; session: Session }
  /** The browser gave us no storage; the app cannot keep anything. */
  | { state: 'no-storage'; lang: Language };

const Context = createContext<Session | null>(null);

export function useSession(): Session {
  const value = useContext(Context);
  if (!value) throw new Error('useSession() needs a <SessionProvider> above it');
  return value;
}

/** Loads settings and chats once, then keeps them in memory in step with storage. */
export function useBoot(): Boot {
  const { storage } = useServices();
  const [loaded, setLoaded] = useState<{ settings: Settings; chats: readonly ChatRecord[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [justDeleted, setJustDeleted] = useState<Session['justDeleted']>(false);

  useEffect(() => {
    let alive = true;
    Promise.all([storage.getSettings(), storage.listChats()])
      .then(([settings, chats]) => {
        if (alive) setLoaded({ settings, chats });
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [storage]);

  const setSetting = useCallback<Session['setSetting']>(
    async (name, value) => {
      try {
        await storage.setSetting(name, value);
      } catch (error) {
        // The language, or which chat was open last, on a full device: it holds until the app is
        // closed. The age is a promise and has to be written down.
        if (name === 'ageConfirmed') throw error;
      }
      // Rendered before the promise resolves: a caller that navigates right after awaiting
      // this must find the new state on the next screen, not the one from before.
      flushSync(() => {
        setJustDeleted(false);
        setLoaded((current) => {
          if (!current) return current;
          const settings = { ...current.settings };
          if (value === undefined) delete settings[name];
          else settings[name] = value;
          return { ...current, settings };
        });
      });
    },
    [storage],
  );

  const refreshChats = useCallback<Session['refreshChats']>(async () => {
    const chats = await storage.listChats();
    flushSync(() => setLoaded((current) => (current ? { ...current, chats } : current)));
    return chats;
  }, [storage]);

  const reset = useCallback<Session['reset']>((left) => {
    flushSync(() => {
      setLoaded({ settings: {}, chats: [] });
      setJustDeleted(left === 'shared' ? 'all but shared' : 'everything');
    });
  }, []);

  const browser = useMemo(() => pickLanguage(browserLanguages()), []);

  return useMemo<Boot>(() => {
    if (failed) return { state: 'no-storage', lang: browser };
    if (!loaded) return { state: 'loading' };
    return {
      state: 'ready',
      session: {
        settings: loaded.settings,
        chats: loaded.chats,
        lang: loaded.settings.language ?? browser,
        setSetting,
        refreshChats,
        reset,
        justDeleted,
      },
    };
  }, [failed, loaded, browser, setSetting, refreshChats, reset, justDeleted]);
}

export function SessionProvider({ session, children }: { session: Session; children: ReactNode }) {
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
