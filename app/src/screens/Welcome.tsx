import { useId, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { navigate } from '../router';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { MIN_AGE } from '../shell/age';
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
  const [failed, setFailed] = useState(false);
  /** Chats from an earlier version, whose owner confirmed a younger age. None of them is
   *  shown, by name or by number, until the question is answered. */
  const before = session.chats.length > 0;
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
    setFailed(false);
    try {
      await session.setSetting('ageConfirmed', { age: MIN_AGE, at: Date.now() });
      // Someone who was here before stays at the address they came to; it opens now.
      if (!before) navigate({ name: 'start' }, { replace: true });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page title={t('first.headline')}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        {session.justDeleted === 'everything' && <Banner tone="good" title={t('settings.delete.done')} />}
        {session.justDeleted === 'all but shared' && (
          <Banner tone="bad" title={t('settings.delete.left.title')}>
            {t('settings.delete.left.body')}
          </Banner>
        )}
        <div className="stack stack--tight">
          <h1 className="display">{t('first.headline')}</h1>
          <p className="lead muted">{t('first.lead')}</p>
        </div>
        {before && <Banner>{t('age.again')}</Banner>}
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
        {failed && (
          <Banner tone="bad" title={t('err.storage.title')}>
            {t('err.storage.body')}
          </Banner>
        )}
        <Button variant="primary" block type="submit" busy={saving}>
          {t('first.start')}
        </Button>
      </form>
    </Page>
  );
}
