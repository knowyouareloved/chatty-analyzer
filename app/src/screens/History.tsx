import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useRunner } from '../narrator/RunnerContext';
import { chatTitle } from '../overview/chatNames';
import { useDesk } from '../reply/DeskContext';
import { vibeWords } from '../reply/words';
import { routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import type { NarrativeRecord, ReplyRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';

type Item = { at: number; chatId: string | null } & ({ kind: 'reply'; record: ReplyRecord } | { kind: 'report'; record: NarrativeRecord });

/** Kept drafts and written reports as one list, newest first. */
export function itemsFrom(replies: readonly ReplyRecord[], reports: readonly NarrativeRecord[]): Item[] {
  return [
    ...replies.map((record): Item => ({ kind: 'reply', at: record.createdAt, chatId: record.chatId, record })),
    ...reports.map((record): Item => ({ kind: 'report', at: record.createdAt, chatId: record.chatId, record })),
  ].sort((a, b) => b.at - a.at);
}

const ALL = 'all';
const NO_CHAT = 'none';

/** What RUMU was asked to write (PRODUCT.md 10.4). A row opens the stored result; opening
 *  sends nothing and makes nothing new. */
export function History() {
  const { t, f } = useI18n();
  const { storage } = useServices();
  const session = useSession();
  const runner = useRunner();
  const desk = useDesk();
  const [items, setItems] = useState<readonly Item[] | null>(null);
  const [filter, setFilter] = useState(ALL);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'' | 'cleared' | 'failed'>('');

  useEffect(() => {
    let alive = true;
    Promise.all([storage.listReplies(), storage.listNarratives()])
      .then(([replies, reports]) => alive && setItems(itemsFrom(replies, reports)))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [storage]);

  const nameOf = (chatId: string | null) => {
    if (chatId === null) return t('history.nochat');
    const chat = session.chats.find((c) => c.id === chatId);
    return chat ? chatTitle(chat) : t('common.them');
  };

  async function clear() {
    setBusy(true);
    try {
      // Nothing that is still on its way may arrive in a history that was just emptied.
      runner?.forget();
      desk.forget();
      await storage.clearHistory();
      setItems([]);
      setState('cleared');
    } catch {
      setState('failed');
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  const chatIds = [...new Set((items ?? []).map((item) => item.chatId))];
  const shown = (items ?? []).filter((item) => filter === ALL || (filter === NO_CHAT ? item.chatId === null : item.chatId === filter));

  return (
    <Page title={t('history.title')} back={{ name: 'settings' }}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-history={items === null ? 'loading' : items.length}>
        <div className="page-head">
          <h1>{t('history.title')}</h1>
          {items !== null && items.length > 0 && <p className="muted">{t('history.lead')}</p>}
        </div>
        {state === 'cleared' && <Banner tone="good" title={t('history.clear.done')} />}
        {state === 'failed' && <Banner tone="bad" title={t('settings.delete.fail')} />}

        {items === null && (
          <p className="visually-hidden" role="status">
            {t('loading')}
          </p>
        )}
        {items !== null && items.length === 0 && (
          <div className="empty">
            <Icon name="history" />
            <h2 className="card__title">{t('history.empty.title')}</h2>
            <p className="muted">{t('history.empty.body')}</p>
          </div>
        )}

        {items !== null && items.length > 0 && (
          <>
            {chatIds.length > 1 && (
              <div className="field">
                <label className="field__label" htmlFor="history-filter">
                  {t('history.filter')}
                </label>
                <div className="select">
                  <select className="field__input" id="history-filter" value={filter} onChange={(e) => setFilter(e.currentTarget.value)}>
                    <option value={ALL}>{t('history.all')}</option>
                    {chatIds.map((id) => (
                      <option key={id ?? NO_CHAT} value={id ?? NO_CHAT}>
                        {nameOf(id)}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevron" />
                </div>
              </div>
            )}
            <ul className="list">
              {shown.map((item) => {
                const date = f.date(new Date(item.at).toISOString());
                const reply = item.kind === 'reply';
                const href = reply ? routeHref({ name: 'history-item', id: item.record.id }) : routeHref({ name: 'narrative', chatId: item.record.chatId });
                return (
                  <li key={reply ? item.record.id : `report-${item.record.chatId}`}>
                    <a className="row" href={href} data-kind={item.kind}>
                      <span className="row__lead" aria-hidden="true">
                        <Icon name={reply ? 'reply' : 'overview'} />
                      </span>
                      <span className="row__body">
                        <span className="row__title row__title--wrap row__title--message">{reply ? item.record.request.incoming.text : item.record.narrative.headline || t('narr.title')}</span>
                        <span className="row__meta">
                          {reply
                            ? t('history.reply.meta', { date, name: nameOf(item.chatId), vibe: t(vibeWords(item.record.request.vibe, item.record.request.style !== undefined).title) })
                            : t('history.report.meta', { date, name: nameOf(item.chatId) })}
                        </span>
                      </span>
                      <span className="row__trail">
                        <Icon name="chevron" />
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
            <Button block onClick={() => setAsking(true)}>
              <Icon name="trash" />
              {t('history.clear')}
            </Button>
          </>
        )}
      </div>

      <Sheet
        open={asking}
        variant="dialog"
        title={t('history.clear.title')}
        busy={busy}
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button block onClick={() => setAsking(false)} disabled={busy} autoFocus>
              {t('history.clear.no')}
            </Button>
            <Button variant="danger" block onClick={() => void clear()} busy={busy}>
              {t('history.clear.yes')}
            </Button>
          </>
        }
      >
        <p>{t('history.clear.body')}</p>
      </Sheet>
    </Page>
  );
}
