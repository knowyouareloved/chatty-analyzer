import { useId } from 'react';
import { useI18n } from '../i18n';
import { Icon } from '../ui/Icon';

/** "What stays on this device": the privacy promise, shown on first run and again in settings. */
export function PromiseCard() {
  const { t } = useI18n();
  const id = useId();
  return (
    <section className="card card--sunk" aria-labelledby={id}>
      <h2 className="label" id={id}>
        {t('promise.title')}
      </h2>
      <ul className="facts">
        <li>
          <Icon name="device" />
          <span>{t('promise.read')}</span>
        </li>
        <li>
          <Icon name="no-eye" />
          <span>{t('promise.none')}</span>
        </li>
        <li>
          <Icon name="person" />
          <span>{t('promise.other')}</span>
        </li>
        <li>
          <Icon name="trash" />
          <span>{t('promise.delete')}</span>
        </li>
      </ul>
    </section>
  );
}

/** An icon and one quiet line: the "read on this device" reassurance. */
export function InlineNote({ children }: { children: string }) {
  return (
    <p className="inline-note">
      <Icon name="lock" />
      <span>{children}</span>
    </p>
  );
}
