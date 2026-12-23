import { useI18n } from '../i18n';
import { routeHref } from '../router';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { useDesk, useDeskState } from './DeskContext';

/**
 * One question when the coach is not sure (PRODUCT.md 9.3). It stands above everything that
 * would be sent, it judges nobody, and both answers look the same. It is a question and not a
 * gate: whoever goes on without answering is not asked again about this message.
 */
export function Doubt() {
  const { t } = useI18n();
  const desk = useDesk();
  const { doubt } = useDeskState();
  if (!doubt) return null;
  return (
    <section className="card" aria-labelledby="doubt" data-doubt>
      <h2 className="card__title" id="doubt">
        {t('reply.doubt.title')}
      </h2>
      <p>{t('reply.doubt.body')}</p>
      <div className="answer">
        <button className="btn" type="button" onClick={() => desk.settle(true)}>
          {t('reply.doubt.yes')}
        </button>
        <button className="btn" type="button" onClick={() => desk.settle(false)}>
          {t('reply.doubt.no')}
        </button>
      </div>
    </section>
  );
}

/** After "it could be": no drafts, and no reason named, because RUMU does not know one. */
export function LeftIt() {
  const { t } = useI18n();
  return (
    <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-left>
      <section className="card" aria-labelledby="stop-title">
        <p className="card__label label">
          <Icon name="pause" />
          {t('reply.stop.label')}
        </p>
        <h1 className="card__title stop__title" id="stop-title">
          {t('reply.doubt.left.title')}
        </h1>
        <ul className="advice">
          <li>{t('reply.doubt.left.no')}</li>
          <li>{t('reply.doubt.left.care')}</li>
        </ul>
        <p>{t('safety.crisis')}</p>
      </section>
      <Button block href={routeHref({ name: 'reply', step: 'write' })}>
        {t('reply.stop.back')}
      </Button>
    </div>
  );
}
