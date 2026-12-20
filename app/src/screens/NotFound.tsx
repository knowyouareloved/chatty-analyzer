import { useI18n } from '../i18n';
import { routeHref } from '../router';
import { Page } from '../shell/Page';
import { Button } from '../ui/Button';

/** An address that leads nowhere (a mistyped link, or a chat that has since been deleted). */
export function NotFound() {
  const { t } = useI18n();
  return (
    <Page title={t('notfound.title')} nav="overview">
      <div className="empty">
        <h1 className="card__title">{t('notfound.title')}</h1>
        <Button variant="primary" href={routeHref({ name: 'home' })}>
          {t('nav.overview')}
        </Button>
      </div>
    </Page>
  );
}

/** The browser gives us no on-device storage, so RUMU cannot keep (or promise) anything. */
export function NoStorage() {
  const { t } = useI18n();
  return (
    <Page title={t('err.storage.title')}>
      <div className="stack">
        <h1>{t('err.storage.title')}</h1>
        <p className="muted">{t('err.storage.body')}</p>
      </div>
    </Page>
  );
}
