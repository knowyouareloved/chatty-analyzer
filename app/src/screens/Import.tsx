import { useState } from 'react';
import { useI18n } from '../i18n';
import { GUIDE_APPS, routeHref } from '../router';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { InlineNote } from '../shell/Promise';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { FilePicker } from '../ui/FilePicker';
import { Icon } from '../ui/Icon';
import { APP_NAMES, CHAT_FILES } from './exports';
import { useShared } from '../native/shared';
import { useImporter } from './useImporter';

/**
 * Import (PRODUCT.md 6.2 and 10.2): choose or drop a file, or paste the text. The picker is the
 * main action, paste the second, and there is a guide for each app. Errors appear above the
 * picker, which stays usable.
 */
export function Import() {
  const { t } = useI18n();
  const session = useSession();
  const importer = useImporter();
  // A file that another app shared into RUMU: as if it had been picked here.
  useShared('file', importer.file);
  const [mode, setMode] = useState<'pick' | 'paste'>('pick');
  const [pasted, setPasted] = useState('');

  if (importer.instead) return <>{importer.instead}</>;

  return (
    <Page title={t('import.title')} back={session.chats.length > 0 ? { name: 'chats' } : { name: 'start' }}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <div className="page-head">
          <h1>{t('import.title')}</h1>
          <p className="muted">{t('import.lead')}</p>
        </div>

        {importer.problem}

        {mode === 'pick' ? (
          <>
            <FilePicker title={t('import.pick')} meta={t('import.pick.meta')} drop={t('import.pick.drop')} accept={CHAT_FILES} onFile={(file) => void importer.file(file)} />
            <InlineNote>{t('import.private')}</InlineNote>
            <Button
              block
              onClick={() => {
                importer.clearProblem();
                setMode('paste');
              }}
            >
              <Icon name="paste" />
              {t('import.paste.open')}
            </Button>
          </>
        ) : (
          <>
            <Field label={t('import.paste.label')} hint={t('import.paste.hint')} value={pasted} onChange={setPasted} multiline rows={7} />
            <Button variant="primary" block onClick={() => importer.paste(pasted)}>
              {t('import.paste.go')}
            </Button>
            <InlineNote>{t('import.private')}</InlineNote>
            <Button
              block
              onClick={() => {
                importer.clearProblem();
                setMode('pick');
              }}
            >
              <Icon name="file" />
              {t('import.pick')}
            </Button>
          </>
        )}

        <section className="stack stack--tight" aria-labelledby="import-how">
          <h2 className="label" id="import-how">
            {t('import.how.title')}
          </h2>
          <ul className="list">
            {GUIDE_APPS.map((app) => (
              <li key={app}>
                <a className="row" href={routeHref({ name: 'guide', app })} data-guide={app}>
                  <span className="row__body">
                    <span className="row__title">{APP_NAMES[app]}</span>
                  </span>
                  <span className="row__trail">
                    <Icon name="chevron" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <div className="stack stack--tight sample">
          <Button variant="quiet" block onClick={importer.sample} describedBy="sample-meta">
            {t('import.sample')}
          </Button>
          <p className="small muted sample__meta" id="sample-meta">
            {t('import.sample.meta')}
          </p>
        </div>
      </div>
    </Page>
  );
}
