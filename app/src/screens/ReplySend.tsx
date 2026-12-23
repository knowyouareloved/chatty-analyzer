import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { chatTitle } from '../overview/chatNames';
import { useDesk, useDeskState } from '../reply/DeskContext';
import { Doubt } from '../reply/Doubt';
import { MOMENTS_MAX, RawRequest, RequestParts } from '../reply/Parts';
import { takeOut } from '../reply/parts';
import { navigate, routeHref, type Route } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { Icon } from '../ui/Icon';

const BACK: Route = { name: 'reply', step: 'write' };

/**
 * Before a reply is asked for (PRODUCT.md 9.4): the request itself, part by part. Every part
 * that can stay on the device has a switch, and every earlier moment one of its own. What the
 * switches leave is the very object that is sent, once, when "Agree and send" is pressed.
 */
export function ReplySend() {
  const { t, f, join } = useI18n();
  const { narrator } = useServices();
  const session = useSession();
  const desk = useDesk();
  const { draft, request, out, answer } = useDeskState();
  const [remember, setRemember] = useState(false);

  // Nothing to show: a reload (the draft lives in memory only), a chat that was deleted, or
  // the user said that the message could be a no, which has a page of its own.
  const chat = session.chats.find((c) => c.id === draft.chatId) ?? null;
  const left = answer.state === 'left';
  const missing = !narrator || !request || (draft.chatId !== null && !chat);
  useEffect(() => {
    if (missing) navigate(left ? { name: 'reply', step: 'options' } : BACK, { replace: true });
  }, [missing, left]);
  if (missing) return null;

  const name = chat ? chatTitle(chat) : t('common.them');
  const chosen = takeOut(request, out);
  const title = t('reply.send.title');

  function agree() {
    void desk.send(chat, { kind: 'seen', remember: remember && chat !== null });
    // Going back from the replies leads to the message, not to a page that was answered.
    navigate({ name: 'reply', step: 'options' }, { replace: true });
  }

  return (
    <Page title={title} back={BACK}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-preview>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="lead muted">{t('reply.send.lead')}</p>
        </div>
        <Doubt />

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
            <span>{chat ? t('consent.other', { name }) : t('reply.send.other')}</span>
          </li>
        </ul>

        <RequestParts request={request} name={name} out={out} onOut={(next) => desk.leaveOut(next)} />

        <p className="inline-note">
          <Icon name="no-eye" />
          <span>{join(t('consent.masked'), t('consent.masked.miss'))}</span>
        </p>
        <RawRequest request={chosen} />

        {chat && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.currentTarget.checked)} aria-describedby="remember-meta" data-remember />
            <span>
              <strong>{t('reply.send.remember')}</strong>
              <span className="small muted check__meta" id="remember-meta">
                {t('reply.send.remember.meta', { n: f.int(MOMENTS_MAX) })}
              </span>
            </span>
          </label>
        )}

        <div className="stack" style={{ '--gap': 'var(--space-3)' } as React.CSSProperties}>
          <p className="small muted">{t('reply.send.once')}</p>
          {/* As on the report's consent screen: two answers that look the same. */}
          <div className="answer">
            <a className="btn" href={routeHref(BACK)}>
              {t('consent.no')}
            </a>
            <button className="btn" type="button" onClick={agree} data-agree>
              {t('consent.agree')}
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}
