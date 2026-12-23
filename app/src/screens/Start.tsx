import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { online } from '../narrator/useAvailability';
import { routeHref } from '../router';
import { useServices } from '../services';
import { Page } from '../shell/Page';
import { Icon, type IconName } from '../ui/Icon';
import { useImporter } from './useImporter';

function DoorBody({ icon, title, meta, open }: { icon: IconName; title: string; meta: string; open: boolean }) {
  return (
    <>
      <Icon name={icon} />
      <span>
        <span className="door__title">{title}</span>
        <span className="door__meta">{meta}</span>
      </span>
      {open ? <Icon name="chevron" /> : <span />}
    </>
  );
}

/**
 * Where to start (PRODUCT.md 10.1): three doors, each of them ending in a result. The one that
 * needs the service cannot be pressed while there is none, says why, and goes to the end. It is
 * not asked whether the service answers: that question is only sent from the reply helper.
 */
export function Start() {
  const { t } = useI18n();
  const { narrator } = useServices();
  const importer = useImporter();
  const [connected, setConnected] = useState(online);
  useEffect(() => {
    const look = () => setConnected(online());
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => {
      window.removeEventListener('online', look);
      window.removeEventListener('offline', look);
    };
  }, []);
  if (importer.instead) return <>{importer.instead}</>;

  const shut = !narrator ? t('start.reply.unset') : !connected ? t('start.reply.offline') : null;
  const sample = (
    <button className="door" type="button" onClick={importer.sample} data-door="sample" key="sample">
      <DoorBody icon="overview" title={t('start.sample')} meta={t('start.sample.meta')} open />
    </button>
  );
  const reply = shut ? (
    <div className="door" aria-disabled="true" role="group" data-door="reply" key="reply">
      <DoorBody icon="reply" title={t('start.reply')} meta={shut} open={false} />
    </div>
  ) : (
    <a className="door" href={routeHref({ name: 'reply', step: 'write' })} data-door="reply" key="reply">
      <DoorBody icon="reply" title={t('start.reply')} meta={t('start.reply.meta')} open />
    </a>
  );
  return (
    <Page title={t('start.title')}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <h1>{t('start.title')}</h1>
        {importer.problem}
        <div className="doors">
          <a className="door" href={routeHref({ name: 'import' })} data-door="chat">
            <DoorBody icon="file" title={t('start.chat')} meta={t('start.chat.meta')} open />
          </a>
          {shut ? [sample, reply] : [reply, sample]}
        </div>
      </div>
    </Page>
  );
}
