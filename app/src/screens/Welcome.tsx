import { useId, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { navigate } from '../router';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { PromiseCard } from '../shell/Promise';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

/**
 * First run: what RUMU is, the privacy promise before anything is asked for, and the age gate.
 * The button is always enabled; pressing it with the box empty explains what is missing and
 * moves focus to the box (PRODUCT.md 6.1).
 */
export function Welcome() {
  const { t } = useI18n();
  const session = useSession();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const noteId = useId();
  const errorId = useId();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!checked) {
      setError(true);
      box.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await session.setSetting('ageConfirmedAt', Date.now());
      navigate({ name: 'import' }, { replace: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page title={t('first.headline')}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        {session.justDeleted && <Banner tone="good" title={t('settings.delete.done')} />}
        <div className="stack stack--tight">
          <h1 className="display">{t('first.headline')}</h1>
          <p className="lead muted">{t('first.lead')}</p>
        </div>
        <PromiseCard />
      </div>
      <form className="page__footer" onSubmit={onSubmit} noValidate>
        <label className="check">
          <input
            ref={box}
            type="checkbox"
            name="age"
            checked={checked}
            aria-describedby={error && !checked ? `${errorId} ${noteId}` : noteId}
            aria-invalid={error && !checked ? true : undefined}
            onChange={(e) => {
              setChecked(e.currentTarget.checked);
              if (e.currentTarget.checked) setError(false);
            }}
          />
          <span>
            <strong>{t('age.check')}</strong>
            <br />
            <span className="small muted" id={noteId}>
              {t('age.note')}
            </span>
          </span>
        </label>
        {error && !checked && (
          <p className="field__error" id={errorId} role="alert">
            {t('age.error')}
          </p>
        )}
        <Button variant="primary" block type="submit" busy={saving}>
          {t('first.start')}
        </Button>
      </form>
    </Page>
  );
}
