import { useEffect, useState } from 'react';
import pkg from '../../package.json';
import { LANGUAGE_NAMES, LANGUAGES, useI18n } from '../i18n';
import { useRunner } from '../narrator/RunnerContext';
import { chatTitle } from '../overview/chatNames';
import { useDesk } from '../reply/DeskContext';
import { SaveCopy } from '../copy/SaveCopy';
import { navigate, routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { PromiseCard } from '../shell/Promise';
import type { ConsentRecord, ReplyConsentRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SegmentedChoice } from '../ui/SegmentedChoice';
import { Sheet } from '../ui/Sheet';

/** The phone may take this long to delete what was shared; after that it counts as not deleted. */
const SHELL_PATIENCE_MS = 5_000;
function withinReason(work: Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the shell did not answer')), SHELL_PATIENCE_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Settings (PRODUCT.md 6.7 and 8.15): the promise again, language, the agreements given for
 *  written reports (each can be taken back), and the one destructive action. */
export function Settings() {
  const { t, f, join, lang } = useI18n();
  const { storage, engine, shell } = useServices();
  const session = useSession();
  const runner = useRunner();
  const desk = useDesk();
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  // The chats the user has agreed to send part of, and the one being asked about.
  const [consents, setConsents] = useState<readonly ConsentRecord[] | null>(null);
  const [revoking, setRevoking] = useState<ConsentRecord | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    let alive = true;
    storage
      .listConsents()
      .then((list) => {
        if (alive) setConsents(list);
      })
      .catch(() => {
        if (alive) setConsents([]);
      });
    return () => {
      alive = false;
    };
  }, [storage]);

  async function revoke(record: ConsentRecord) {
    setRevokeBusy(true);
    try {
      // A request this agreement started may still be on its way: it is abandoned, and its
      // answer is not kept. (What has already left cannot be called back, as the dialog says.)
      runner?.forget(record.chatId);
      await storage.deleteConsent(record.chatId);
      setConsents((list) => (list ?? []).filter((c) => c.chatId !== record.chatId));
      setRevoked(true);
    } catch {
      setFailed(true);
    } finally {
      setRevokeBusy(false);
      setRevoking(null);
    }
  }

  const n = session.chats.length;
  const stored =
    n === 0 ? t('settings.stored.none') : n === 1 ? t('settings.stored.one') : t('settings.stored', { n: f.int(n) });

  async function deleteEverything() {
    setDeleting(true);
    setFailed(false);
    try {
      // Before storage is emptied: a report or replies on their way must not arrive afterwards
      // and put part of a chat back.
      runner?.forget();
      desk.wipe();
      // What another app shared and nobody opened yet is part of everything. It lies elsewhere:
      // neither keeps the other from being deleted, and what is left is said.
      const [stored, shared] = await Promise.allSettled([storage.deleteEverything(), withinReason(shell.clear())]);
      if (stored.status === 'rejected') throw stored.reason;
      engine.forget();
      session.reset(shared.status === 'rejected' ? 'shared' : undefined);
      // Back to the very beginning; the first-run screen says what is gone and what is not.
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
                  <span className="row__title row__title--wrap">{stored}</span>
                  <span className="row__meta">{shell.native ? join(t('chats.local'), t('native.backup')) : t('chats.local')}</span>
                </span>
              </div>
            </li>
            <li>
              <a className="row" href={routeHref({ name: 'history' })}>
                <span className="row__lead" aria-hidden="true">
                  <Icon name="history" />
                </span>
                <span className="row__body">
                  <span className="row__title row__title--wrap">{t('history.title')}</span>
                  <span className="row__meta">{t('history.lead')}</span>
                </span>
                <span className="row__trail">
                  <Icon name="chevron" />
                </span>
              </a>
            </li>
            <li>
              <SaveCopy />
            </li>
            <li>
              <button className="row row--danger" type="button" aria-haspopup="dialog" onClick={() => setAsking(true)}>
                <span className="row__lead" aria-hidden="true">
                  <Icon name="trash" />
                </span>
                <span className="row__body">
                  <span className="row__title row__title--wrap">{t('settings.delete')}</span>
                  <span className="row__meta">{t('settings.delete.meta')}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <section className="stack stack--tight" aria-labelledby="settings-narr">
          <h2 className="label" id="settings-narr">
            {t('settings.narr.title')}
          </h2>
          {revoked && <Banner tone="good" title={t('settings.consent.revoke.done')} />}
          {consents !== null &&
            (consents.length === 0 ? (
              <p className="small muted">{t('settings.consent.none')}</p>
            ) : (
              <ul className="list">
                {consents.map((record) => {
                  const chat = session.chats.find((c) => c.id === record.chatId);
                  return (
                    <li key={record.chatId} data-consent-chat={record.chatId}>
                      <div className="row">
                        <span className="row__body">
                          <span className="row__title">{chat ? chatTitle(chat) : record.chatId}</span>
                          <span className="row__meta">
                            {t('settings.consent.on', { date: f.day(record.agreedAt) })}
                          </span>
                        </span>
                        <button className="btn btn--small" type="button" aria-haspopup="dialog" onClick={() => setRevoking(record)}>
                          {t('settings.consent.revoke')}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ))}
        </section>

        <ReplyAgreements />

        <Voice />

        <PromiseCard />

        <section className="stack stack--tight" aria-labelledby="settings-about">
          <h2 className="label" id="settings-about">
            {t('settings.about')}
          </h2>
          <ul className="list">
            {(['privacy', 'terms', 'support'] as const).map((page) => (
              <li key={page}>
                <a className="row" href={`./legal/${page}.${lang}.html`} data-legal={page}>
                  <span className="row__body">
                    <span className="row__title row__title--wrap">{t(`settings.${page}`)}</span>
                  </span>
                  <span className="row__trail">
                    <Icon name="chevron" />
                  </span>
                </a>
              </li>
            ))}
            <li>
              <div className="row">
                <span className="row__body">
                  <span className="row__title">RUMU</span>
                  <span className="row__meta" lang="en">
                    {t('app.tagline')}
                  </span>
                  <span className="row__meta">{t('settings.age')}</span>
                </span>
                <span className="row__trail mono">{t('settings.version', { v: pkg.version })}</span>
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

      <Sheet
        open={revoking !== null}
        variant="dialog"
        title={t('settings.consent.revoke.title')}
        busy={revokeBusy}
        onClose={() => setRevoking(null)}
        actions={
          <>
            <Button block onClick={() => setRevoking(null)} disabled={revokeBusy} autoFocus>
              {t('settings.consent.revoke.no')}
            </Button>
            <Button variant="danger" block onClick={() => revoking && void revoke(revoking)} busy={revokeBusy}>
              {t('settings.consent.revoke.yes')}
            </Button>
          </>
        }
      >
        <p>{t('settings.consent.revoke.body')}</p>
      </Sheet>
    </Page>
  );
}

/** The chats whose reply preview is skipped (PRODUCT.md 9.10). Taking that back needs no
 *  question first: all it does is show more, next time. */
function ReplyAgreements() {
  const { t, f } = useI18n();
  const { storage } = useServices();
  const session = useSession();
  const desk = useDesk();
  const [list, setList] = useState<readonly ReplyConsentRecord[] | null>(null);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    storage
      .listReplyConsents()
      .then((all) => {
        if (alive) setList(all);
      })
      .catch(() => {
        if (alive) setList([]);
      });
    return () => {
      alive = false;
    };
  }, [storage]);

  async function takeBack(chatId: string) {
    // Replies this agreement sent for may still be on their way: abandoned, and not kept.
    desk.forget(chatId);
    setFailed(false);
    try {
      await storage.deleteReplyConsent(chatId);
    } catch {
      return setFailed(true);
    }
    setList((all) => (all ?? []).filter((c) => c.chatId !== chatId));
    setDone(true);
  }

  return (
    <section className="stack stack--tight" aria-labelledby="settings-reply">
      <h2 className="label" id="settings-reply">
        {t('settings.reply.title')}
      </h2>
      {done && <Banner tone="good" title={t('settings.reply.revoke.done')} />}
      {failed && <Banner tone="bad" title={t('settings.delete.fail')} />}
      {list !== null &&
        (list.length === 0 ? (
          <p className="small muted">{t('settings.reply.none')}</p>
        ) : (
          <ul className="list">
            {list.map((record) => {
              const chat = session.chats.find((c) => c.id === record.chatId);
              const title = chat ? chatTitle(chat) : record.chatId;
              return (
                <li key={record.chatId} data-reply-chat={record.chatId}>
                  <div className="row">
                    <span className="row__body">
                      <span className="row__title">{title}</span>
                      <span className="row__meta">{t('settings.reply.on', { date: f.day(record.agreedAt) })}</span>
                    </span>
                    <button className="btn btn--small" type="button" aria-label={`${t('settings.reply.revoke')}: ${title}`} onClick={() => void takeBack(record.chatId)}>
                      {t('settings.reply.revoke')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ))}
    </section>
  );
}

/** "Sounds like me" and "not like me": how many, what for, and forgetting them. */
function Voice() {
  const { t, f } = useI18n();
  const { storage } = useServices();
  const [n, setN] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    storage
      .listReplies()
      .then((all) => alive && setN(all.reduce((sum, record) => sum + record.feedback.length, 0)))
      .catch(() => alive && setN(0));
    return () => {
      alive = false;
    };
  }, [storage]);

  async function forget() {
    setFailed(false);
    try {
      await storage.clearFeedback();
    } catch {
      return setFailed(true);
    }
    setN(0);
    setDone(true);
  }

  return (
    <section className="stack stack--tight" aria-labelledby="settings-voice" data-thumbs={n ?? undefined}>
      <h2 className="label" id="settings-voice">
        {t('settings.voice.title')}
      </h2>
      {done && <Banner tone="good" title={t('settings.voice.done')} />}
      {failed && <Banner tone="bad" title={t('settings.delete.fail')} />}
      {n === 0 && !done && <p className="small muted">{t('settings.voice.none')}</p>}
      {n !== null && n > 0 && (
        <>
          <ul className="list">
            <li>
              <div className="row">
                <span className="row__body">
                  <span className="row__title row__title--wrap">{n === 1 ? t('settings.voice.count.one') : t('settings.voice.count', { n: f.int(n) })}</span>
                  <span className="row__meta">{t('settings.voice.meta')}</span>
                </span>
              </div>
            </li>
          </ul>
          <button className="btn btn--small settings__small" type="button" onClick={() => void forget()}>
            {t('settings.voice.clear')}
          </button>
        </>
      )}
    </section>
  );
}
