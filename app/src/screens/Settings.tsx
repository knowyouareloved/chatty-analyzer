import { useState } from 'react';
import pkg from '../../package.json';
import { LANGUAGE_NAMES, LANGUAGES, useI18n } from '../i18n';
import { navigate } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { PromiseCard } from '../shell/Promise';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SegmentedChoice } from '../ui/SegmentedChoice';
import { Sheet } from '../ui/Sheet';

/** Settings (PRODUCT.md 6.7): the promise again, language, and the one destructive action. */
export function Settings() {
  const { t, f, lang } = useI18n();
  const { storage } = useServices();
  const session = useSession();
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const n = session.chats.length;
  const stored =
    n === 0 ? t('settings.stored.none') : n === 1 ? t('settings.stored.one') : t('settings.stored', { n: f.int(n) });

  async function deleteEverything() {
    setDeleting(true);
    setFailed(false);
    try {
      await storage.deleteEverything();
      session.reset();
      // Back to the very beginning; the first-run screen confirms that everything is gone.
      navigate({ name: 'home' }, { replace: true });
    } catch {
      setFailed(true);
      setAsking(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Page title={t('settings.title')} nav="settings">
      <div className="stack" style={{ '--gap': 'var(--space-6)' } as React.CSSProperties}>
        <h1>{t('settings.title')}</h1>

        {failed && <Banner tone="bad" title={t('settings.delete.fail')} />}

        <section className="stack stack--tight" aria-labelledby="settings-language">
          <h2 className="label" id="settings-language">
            {t('settings.language')}
          </h2>
          <SegmentedChoice
            labelledBy="settings-language"
            options={LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code], lang: code }))}
            value={lang}
            onChange={(code) => void session.setSetting('language', code)}
          />
        </section>

        <section className="stack stack--tight" aria-labelledby="settings-data">
          <h2 className="label" id="settings-data">
            {t('settings.data')}
          </h2>
          <ul className="list">
            <li>
              <div className="row">
                <span className="row__lead" aria-hidden="true">
                  <Icon name="device" />
                </span>
                <span className="row__body">
                  <span className="row__title">{stored}</span>
                  <span className="row__meta">{t('chats.local')}</span>
                </span>
              </div>
            </li>
            <li>
              <button className="row row--danger" type="button" aria-haspopup="dialog" onClick={() => setAsking(true)}>
                <span className="row__lead" aria-hidden="true">
                  <Icon name="trash" />
                </span>
                <span className="row__body">
                  <span className="row__title">{t('settings.delete')}</span>
                  <span className="row__meta">{t('settings.delete.meta')}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <PromiseCard />

        <section className="stack stack--tight" aria-labelledby="settings-about">
          <h2 className="label" id="settings-about">
            {t('settings.about')}
          </h2>
          <ul className="list">
            <li>
              <div className="row">
                <span className="row__body">
                  <span className="row__title">RUMU</span>
                  <span className="row__meta" lang="en">
                    {t('app.tagline')}
                  </span>
                </span>
                <span className="row__trail mono">{t('settings.version', { v: pkg.version })}</span>
              </div>
            </li>
            <li>
              <div className="row">
                <span className="row__body">
                  <span className="row__meta">{t('settings.age')}</span>
                </span>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <Sheet
        open={asking}
        variant="dialog"
        title={t('settings.delete.title')}
        busy={deleting}
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button block onClick={() => setAsking(false)} disabled={deleting} autoFocus>
              {t('settings.delete.no')}
            </Button>
            <Button variant="danger" block onClick={() => void deleteEverything()} busy={deleting}>
              {t('settings.delete.yes')}
            </Button>
          </>
        }
      >
        <p>{t('settings.delete.body')}</p>
      </Sheet>
    </Page>
  );
}
