import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { useRoute } from '../router';
import { registerServiceWorker, type PwaEvents } from './register';

type Notice = { kind: 'offline' } | { kind: 'update'; apply: () => void } | null;

interface UpdatePromptProps {
  /** Starts the service worker; replaced in tests. */
  register?: (events: PwaEvents) => unknown;
}

/**
 * Tells the user, without interrupting, that RUMU now works offline or that a new version is
 * ready. Both are neutral status banners (PRODUCT.md 6.8), never a dialog; the new version is
 * only switched to when the user presses Reload.
 */
export function UpdatePrompt({ register = registerServiceWorker }: UpdatePromptProps) {
  const { t } = useI18n();
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    void register({
      onOfflineReady: () => setNotice((current) => current ?? { kind: 'offline' }),
      onUpdateReady: (apply) => setNotice({ kind: 'update', apply }),
    });
  }, [register]);

  // "Works offline" is good to know once; it steps aside after a few seconds.
  // Held back while someone reads what would be sent, or why there is no draft: nothing may
  // lie over those pages, however short.
  const route = useRoute();
  const quiet = route.name === 'consent' || (route.name === 'reply' && route.step !== 'write');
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
