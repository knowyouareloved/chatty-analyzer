import type { ModelStop, Situation, StopReason } from '../core';
import { useI18n } from '../i18n';
import { routeHref } from '../router';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { Icon } from '../ui/Icon';
import { STOP_WORDS } from './words';

/** The three that call for the safety card's look; someone saying no is not an alarm. */
const SERIOUS: ReadonlySet<StopReason> = new Set(['crisis', 'danger', 'minor']);

type StopProps = { by: 'device'; situation: Situation } | { by: 'model'; reason: ModelStop };

/**
 * The stop coach (PRODUCT.md 9.3). It takes the place of the replies: what was read, why there
 * is no draft, what one can do. There is no way to go on regardless, only back to the message
 * in case RUMU misread it. A crisis is never quoted back at anyone, and never joked about.
 */
export function StopCoach(props: StopProps) {
  const { t, f, join } = useI18n();
  const situation = props.by === 'device' ? props.situation : null;
  const reason: StopReason = props.by === 'model' ? props.reason : (props.situation.reason ?? 'said-no');
  const words = STOP_WORDS[reason];
  const count = situation?.count;

  let body = t(words.body);
  if (count && reason === 'silence') {
    // "0 days ago" and "1 days ago" are not how anybody says it.
    const key = count.n === 1 ? 'reply.stop.silence.body.one' : count.days === 0 ? 'reply.stop.silence.body.same' : count.days === 1 ? 'reply.stop.silence.body.day' : 'reply.stop.silence.body';
    body = t(key, { n: f.int(count.n), days: f.int(count.days) });
  } else if (count && reason === 'fading') {
    body = t(count.days <= 1 ? 'reply.stop.fading.body.day' : 'reply.stop.fading.body', { n: f.int(count.n), days: f.int(count.days) });
  }

  const quoted = situation?.words && reason !== 'crisis' && reason !== 'danger' ? situation.words : null;
  const where =
    situation?.where === 'chat'
      ? situation.message
        ? t('reply.stop.where.chat', { date: f.date(situation.message.iso) })
        : null
      : situation?.where
        ? t(`reply.stop.where.${situation.where}`)
        : null;

  return (
    <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-stop={reason} data-stop-by={props.by}>
      <section className={cx('card', SERIOUS.has(reason) && 'card--warn')} aria-labelledby="stop-title">
        <p className="card__label label">
          <Icon name={SERIOUS.has(reason) ? 'notice' : 'pause'} />
          {t('reply.stop.label')}
        </p>
        <h1 className="card__title stop__title" id="stop-title">
          {t(words.title)}
        </h1>
        <p>{body}</p>
        {situation?.asOf && <p className="small muted">{t('reply.stop.silence.asof', { date: f.date(situation.asOf) })}</p>}
        {reason === 'crisis' && <p>{t('safety.crisis')}</p>}
        {quoted && (
          <div className="stack stack--tight">
            <p className="label">{t('reply.stop.saw')}</p>
            <div className="quoted">
              <p data-stop-words>{t('reply.quote', { text: quoted })}</p>
              {where && <p className="small muted">{where}</p>}
            </div>
          </div>
        )}
        <h2 className="label">{t('reply.stop.do')}</h2>
        <ul className="advice">
          {words.todo.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
        {(reason === 'crisis' || reason === 'danger') && <p>{t('safety.emergency')}</p>}
      </section>

      <p className="inline-note">
        <Icon name={props.by === 'model' ? 'send' : 'device'} />
        <span>{props.by === 'model' ? t('reply.stop.model') : count ? t('reply.stop.device') : join(t('reply.stop.device'), t('reply.stop.wrong'))}</span>
      </p>
      <Button block href={routeHref({ name: 'reply', step: 'write' })}>
        {t('reply.stop.back')}
      </Button>
    </div>
  );
}
