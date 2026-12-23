import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { useRoute, type Route } from '../router';
import { registerServiceWorker, type PwaEvents } from './register';

type Notice = { kind: 'offline' } | { kind: 'update'; apply: () => void } | null;

interface UpdatePromptProps {
  /** Starts the service worker; replaced in tests. */
  register?: (events: PwaEvents) => unknown;
  /** The age question is on the screen, whatever the address says. */
  held?: boolean;
}

/** The screens with the navigation at their foot and nothing pressing on them. */
export function hasRoom(route: Route): boolean {
  switch (route.name) {
    case 'home':
    case 'overview':
    case 'report':
    case 'chats':
    case 'settings':
      return true;
    case 'reply':
      return route.step === 'write';
    default:
      return false;
  }
}

/**
 * Tells the user, without interrupting, that RUMU now works offline or that a new version is
 * ready. Both are neutral status banners (PRODUCT.md 6.8), never a dialog; the new version is
 * only switched to when the user presses Reload.
 */
export function UpdatePrompt({ register = registerServiceWorker, held = false }: UpdatePromptProps) {
  const { t } = useI18n();
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    void register({
      onOfflineReady: () => setNotice((current) => current ?? { kind: 'offline' }),
      onUpdateReady: (apply) => setNotice({ kind: 'update', apply }),
    });
  }, [register]);

  // "Works offline" is good to know once; it steps aside after a few seconds.
  // Shown above the navigation, and only on the screens that have one: elsewhere there is a
  // button at the foot of the page, or something to be read before agreeing, and nothing may
  // lie over those. It waits for the next screen where it is in nobody's way.
  const room = hasRoom(useRoute());
  const quiet = held || !room;
  useEffect(() => {
    if (notice?.kind !== 'offline' || quiet) return;
    const timer = setTimeout(() => setNotice((current) => (current?.kind === 'offline' ? null : current)), 6000);
    return () => clearTimeout(timer);
  }, [notice, quiet]);

  if (!notice || quiet) return null;
  return (
    <div className="update">
      {notice.kind === 'offline' ? (
        <Banner tone="good">{t('offline.ready')}</Banner>
      ) : (
        <Banner
          action={
            <Button small variant="quiet" onClick={notice.apply}>
              {t('update.reload')}
            </Button>
          }
        >
          {t('update.ready')}
        </Banner>
      )}
    </div>
  );
}
