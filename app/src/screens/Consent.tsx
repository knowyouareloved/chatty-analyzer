import { useEffect, useId, useState } from 'react';
import type { ExcerptWhy, NarrativeRequest } from '../core';
import { prepareRequest } from '../flows/narrativeRequest';
import { LANGUAGE_NAMES, useI18n, type Key } from '../i18n';
import { Message } from '../narrative/Message';
import { useRunner } from '../narrator/RunnerContext';
import { chatTitle } from '../overview/chatNames';
import { navigate, routeHref, type Route } from '../router';
import { useServices } from '../services';
import { Page } from '../shell/Page';
import type { ChatRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Icon } from '../ui/Icon';

const WHY: Record<ExcerptWhy, Key> = {
  safety: 'consent.why.safety',
  context: 'consent.why.context',
  pivot: 'consent.why.pivot',
  long: 'consent.why.long',
  recent: 'consent.why.recent',
};

type Preview =
  | { state: 'loading' }
  /** `stale`: the names choice changed and the new request is still being worked out. */
  | { state: 'ready'; request: NarrativeRequest; stale: boolean }
  | { state: 'failed' };

/**
 * Consent (PRODUCT.md 8.10): its own screen, never a dialog. It renders the request object
 * itself, the very one that is sent if the user agrees: where it goes, the names, the numbers
 * (opening in place, exactly as sent), and every message in full with masks shown as masks.
 * Nothing is sent from here until "Agree and send" is pressed, and then exactly once.
 */
export function Consent({ chat }: { chat: ChatRecord }) {
  const { t, f, lang, join } = useI18n();
  const services = useServices();
  const { narrator } = services;
  const runner = useRunner();
  const [sendNames, setSendNames] = useState(false);
  const [preview, setPreview] = useState<Preview>({ state: 'loading' });
  const group = useId();
  const back: Route = { name: 'narrative', chatId: chat.id };

  // Without a narrator (or while one request is already on its way) there is nothing to agree to.
  const sending = runner?.get(chat.id).state === 'sending';
  useEffect(() => {
    if (!narrator || !runner || sending) navigate(back, { replace: true });
  }, [narrator, runner, sending, chat.id]);

  useEffect(() => {
    if (!narrator) return;
    let alive = true;
    setPreview((current) => (current.state === 'ready' ? { ...current, stale: true } : { state: 'loading' }));
    prepareRequest(services, chat, lang, sendNames)
      .then((request) => {
        if (alive) setPreview({ state: 'ready', request, stale: false });
      })
      .catch(() => {
        if (alive) setPreview({ state: 'failed' });
      });
    return () => {
      alive = false;
    };
  }, [services, narrator, chat, lang, sendNames]);

  if (!narrator || !runner) return null;

  const them = chatTitle(chat);
  const me = chat.me ?? t('common.you');
  const title = t('consent.title');

  if (preview.state === 'failed') {
    return (
      <Page title={title} back={back}>
        <div className="stack">
          <h1>{title}</h1>
          <Banner tone="bad" title={t('err.read.title')}>
            {t('err.read.body')}
          </Banner>
        </div>
      </Page>
    );
  }

  // While the request is worked out, the frame and the heading are already the final ones:
  // focus moved to the heading when the screen opened, and it has to stay on a living element.
  if (preview.state === 'loading') {
    return (
      <Page title={title} back={back}>
        <div className="stack" style={{ '--gap': 'var(--space-6)' } as React.CSSProperties} data-consent="loading">
          <div className="page-head">
            <h1>{title}</h1>
            <p className="lead muted">{t('consent.lead')}</p>
          </div>
          <p className="muted" role="status">
            {t('loading')}
          </p>
        </div>
      </Page>
    );
  }

  const { request, stale } = preview;
  const n = request.excerpts.length;

  function agree() {
    if (stale || !runner) return;
    // Exactly the object on this screen. The runner remembers the agreement, then sends once.
    void runner.start(chat.id, request, { me: chat.me, sendNames, remember: true });
    navigate(back, { replace: true });
  }

  return (
    <Page title={title} back={back}>
      <div className="stack" style={{ '--gap': 'var(--space-6)' } as React.CSSProperties} data-consent={stale ? 'stale' : 'ready'}>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="lead muted">{t('consent.lead')}</p>
        </div>

        <ul className="facts">
          <li>
            <Icon name="send" />
            <span>{t('consent.where', { host: new URL(narrator.origin).host })}</span>
          </li>
          <li>
            <Icon name="no-eye" />
            <span>{t('consent.keeps')}</span>
          </li>
          <li>
            <Icon name="person" />
            <span>{t('consent.other', { name: them })}</span>
          </li>
        </ul>

        <fieldset className="choices stack" style={{ '--gap': 'var(--space-3)' } as React.CSSProperties}>
          <legend className="label">{t('consent.names.title')}</legend>
          <label className="choice choice--wrap">
            <input type="radio" name={group} checked={!sendNames} onChange={() => setSendNames(false)} />
            <span className="choice__body">
              <span className="choice__title">{t('consent.names.plain', { a: 'You', b: 'Them' })}</span>
            </span>
          </label>
          <label className="choice choice--wrap">
            <input type="radio" name={group} checked={sendNames} onChange={() => setSendNames(true)} />
            <span className="choice__body">
              <span className="choice__title">{t('consent.names.real')}</span>
              <span className="choice__meta">{t('consent.names.real.meta', { a: me, b: them })}</span>
            </span>
          </label>
          <p className="small muted">{t('consent.names.note')}</p>
        </fieldset>

        <section className="card" aria-labelledby="consent-what">
          <h2 className="card__title" id="consent-what">
            {t('consent.list.title')}
          </h2>
          <ul className="facts facts--count">
            <li data-item="lang">
              <span>{t('consent.item.lang', { lang: LANGUAGE_NAMES[request.lang] })}</span>
            </li>
            <li data-item="names">
              <span>{t('consent.item.names', { a: request.names.you, b: request.names.them })}</span>
            </li>
            <li data-item="stats">
              <span>{t('consent.item.stats')}</span>
              <span className="small muted">{t('consent.item.stats.meta')}</span>
            </li>
            <li data-item="excerpts">
              <span>
                {n === 0 ? t('consent.item.excerpts.none') : n === 1 ? t('consent.item.excerpts.one') : t('consent.item.excerpts', { n: f.int(n) })}
              </span>
            </li>
          </ul>
          <details className="rests">
            <summary>
              {t('consent.stats.show')}
              <Icon name="chevron" />
            </summary>
            {/* The numbers as they are sent: the same object, printed. Scrollable from the keyboard. */}
            <pre className="raw" tabIndex={0} lang="en" aria-label={t('consent.item.stats')}>
              {JSON.stringify(request.stats, null, 2)}
            </pre>
          </details>
        </section>

        {n > 0 && (
          <section className="card" aria-labelledby="consent-messages">
            <h2 className="card__title" id="consent-messages">
              {t('consent.excerpts.title')}
            </h2>
            <p className="small muted">{t('consent.excerpts.explain')}</p>
            <div className="stack">
              {request.excerpts.map((excerpt) => (
                <div key={excerpt.id} data-excerpt={excerpt.id}>
                  <Message sender={excerpt.sender} themName={them} when={f.dateTime(excerpt.iso)} text={excerpt.text} why={t(WHY[excerpt.why])} />
                </div>
              ))}
            </div>
            <p className="inline-note">
              <Icon name="info" />
              <span>{join(t('consent.masked'), t('consent.masked.miss'))}</span>
            </p>
          </section>
        )}

        <div className="stack" style={{ '--gap': 'var(--space-3)' } as React.CSSProperties}>
          <p className="small muted">{join(t('consent.once'), t('consent.remember'))}</p>
          {/* The one screen with no primary button: both answers look the same. */}
          <div className="answer">
            <a className="btn" href={routeHref(back)}>
              {t('consent.no')}
            </a>
            <button className="btn" type="button" onClick={agree} disabled={stale} data-agree>
              {t('consent.agree')}
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}
