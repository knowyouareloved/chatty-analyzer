import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { REPLY_LIMITS } from '../core';
import { useI18n } from '../i18n';
import { useDesk } from '../reply/DeskContext';
import { navigate, routeHref, useRoute, type Route } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { oldEnough } from '../shell/age';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import type { SharedItem } from './shell';

// What other apps shared into RUMU (PRODUCT.md 11.1). It waits, unread, as one line above the
// screen until it is opened or thrown away. Opening it only carries it to the screen that a
// picked file would have gone to: the same reading, the same previews, nothing sent by itself.

/** Which screen takes it. A long text is a pasted chat, not a message to answer. */
type Target = 'file' | 'image';
const ROUTES: Record<Target, Route> = { file: { name: 'import' }, image: { name: 'reply', step: 'picture' } };

interface Handed {
  id: string;
  target: Target;
  file: File;
}

interface Shared {
  /** The newest that waits: whoever just shared something and opened RUMU means that one. */
  next: SharedItem | null;
  busy: boolean;
  /** The last one could not be read any more. */
  lost: boolean;
  open(item: SharedItem): Promise<void>;
  discard(item: SharedItem): void;
  handed: Handed | null;
  claim(id: string): boolean;
  finish(id: string): Promise<void>;
}

const Context = createContext<Shared | null>(null);

export function SharedProvider({ children }: { children: ReactNode }) {
  const { shell } = useServices();
  const session = useSession();
  const desk = useDesk();
  const route = useRoute();
  // Nothing is looked at before the age question is answered.
  const allowed = oldEnough(session.settings);
  const [items, setItems] = useState<readonly SharedItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const [handed, setHanded] = useState<Handed | null>(null);
  /** Taken over by a screen, thrown away, or gone: never offered again. */
  const over = useRef(new Set<string>());

  useEffect(() => {
    if (!shell.native || !allowed) {
      setItems([]);
      setHanded(null);
      return;
    }
    let alive = true;
    const look = () => void shell.inbox().then((all) => alive && setItems(all.filter((item) => !over.current.has(item.id))));
    look();
    const stop = shell.onInbox(look);
    return () => {
      alive = false;
      stop();
    };
  }, [shell, allowed]);

  // Carried to a screen that could not take it, and they went on: it waits again.
  const arrived = useRef(false);
  const here = routeHref(route);
  useEffect(() => {
    if (!handed) arrived.current = false;
    else if (here === routeHref(ROUTES[handed.target])) arrived.current = true;
    // Only this one: another may have been handed over since this was drawn.
    else if (arrived.current) setHanded((now) => (now === handed ? null : now));
  }, [handed, here]);

  const drop = useCallback((id: string) => {
    over.current.add(id);
    setItems((all) => all.filter((item) => item.id !== id));
  }, []);

  const value = useMemo<Shared>(
    () => ({
      next: items.at(-1) ?? null,
      busy,
      lost,
      handed,
      async open(item) {
        setBusy(true);
        setLost(false);
        try {
          const file = await item.open();
          if (item.kind === 'text') {
            const text = await file.text();
            if (Array.from(text).length <= REPLY_LIMITS.incoming) {
              desk.edit({ text, note: '', before: [] });
              drop(item.id);
              void shell.done(item.id);
              navigate({ name: 'reply', step: 'write' });
              return;
            }
          }
          const target = item.kind === 'image' ? 'image' : 'file';
          navigate(ROUTES[target]);
          // (A text has no name of its own that would say what it is.)
          setHanded({ id: item.id, target, file: item.kind === 'text' ? new File([file], 'shared.txt', { type: 'text/plain' }) : file });
        } catch {
          drop(item.id);
          void shell.done(item.id);
          setLost(true);
        } finally {
          setBusy(false);
        }
      },
      discard(item) {
        setLost(false);
        drop(item.id);
        void shell.done(item.id);
      },
      claim(id) {
        if (over.current.has(id)) return false;
        drop(id);
        setHanded(null);
        return true;
      },
      finish: (id) => shell.done(id),
    }),
    [items, busy, lost, handed, shell, desk, drop],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * The screen that reads such files takes what was handed to it, once. Only when `take` is
 * through, whatever came of it, is the shared file deleted from where it waited: a crash in
 * the middle of a long import loses nothing.
 */
export function useShared(target: Target, take: (file: File) => void | Promise<void>, ready = true): void {
  const shared = useContext(Context);
  const latest = useRef(take);
  latest.current = take;
  const handed = shared?.handed?.target === target ? shared.handed : null;
  useEffect(() => {
    if (!shared || !handed || !ready || !shared.claim(handed.id)) return;
    const through = () => shared.finish(handed.id);
    void Promise.resolve(latest.current(handed.file)).then(through, through);
  }, [shared, handed, ready]);
}

const WORDS = { file: 'native.inbox.file', image: 'native.inbox.image', text: 'native.inbox.text' } as const;

/** The line itself. It takes its own room at the top of a page and lies over nothing. */
export function SharedLine() {
  const { t } = useI18n();
  const shared = useContext(Context);
  if (!shared) return null;
  const { next, busy, lost } = shared;
  return (
    <div className="shared" role="status" data-shared={next?.kind}>
      {lost && !next && <Banner tone="bad" title={t('err.read.title')} />}
      {next && (
        <section className="card shared__card">
          <p>
            {t(WORDS[next.kind])}
            {next.kind === 'file' && <span className="shared__name small muted">{next.name}</span>}
          </p>
          <div className="answer">
            <Button small onClick={() => shared.discard(next)} disabled={busy}>
              {t('native.inbox.discard')}
            </Button>
            <Button small onClick={() => void shared.open(next)} busy={busy}>
              {t('native.inbox.open')}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
