import { useState } from 'react';
import { splitAtSeparator } from '../i18n/split';
import { useI18n } from '../i18n';
import { useRunner } from '../narrator/RunnerContext';
import { chatTitle, initial } from '../overview/chatNames';
import { useDesk } from '../reply/DeskContext';
import { routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { InlineNote } from '../shell/Promise';
import type { ChatRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';

/** Every chat stored on this device, newest import first (PRODUCT.md 6.6). */
export function Chats() {
  const { t, f } = useI18n();
  const { storage, engine } = useServices();
  const session = useSession();
  const runner = useRunner();
  const desk = useDesk();
  const [doomed, setDoomed] = useState<ChatRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const chats = session.chats;

  async function confirmDelete() {
    if (!doomed) return;
    setDeleting(true);
    setFailed(false);
    try {
      // A report being written for this chat, or replies on their way, are abandoned with it.
      runner?.forget(doomed.id);
      desk.wipe(doomed.id);
      await storage.deleteChat(doomed.id);
      engine.forget();
      if (session.settings.lastChatId === doomed.id) await session.setSetting('lastChatId', undefined);
      await session.refreshChats();
      setDoomed(null);
    } catch {
      setFailed(true);
      setDoomed(null);
    } finally {
      setDeleting(false);
    }
  }

  const meta = (chat: ChatRecord) => {
    if (!chat.firstIso || !chat.lastIso) return t('me.count', { n: f.int(chat.messageCount) });
    if (chat.messageCount === 1) return t('chats.row.meta.one', { from: f.date(chat.firstIso) });
    if (chat.firstIso.slice(0, 10) === chat.lastIso.slice(0, 10)) {
      return t('chats.row.meta.day', { n: f.int(chat.messageCount), from: f.date(chat.firstIso) });
    }
    return t('chats.row.meta', { n: f.int(chat.messageCount), from: f.date(chat.firstIso), to: f.date(chat.lastIso) });
  };

  return (
    <Page title={t('chats.title')} nav="chats">
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <div className="page-head__row">
          <h1>{t('chats.title')}</h1>
          {chats.length > 0 && (
            <Button small href={routeHref({ name: 'import' })}>
              <Icon name="plus" />
              {t('chats.add')}
            </Button>
          )}
        </div>

        {failed && <Banner tone="bad" title={t('settings.delete.fail')} />}

        {chats.length === 0 ? (
          <div className="empty">
            <Icon name="chats" />
            <h2 className="card__title">{t('chats.empty.title')}</h2>
            <p className="muted">{t('chats.empty.body')}</p>
            <Button variant="primary" href={routeHref({ name: 'import' })}>
              <Icon name="plus" />
              {t('chats.add')}
            </Button>
          </div>
        ) : (
          <>
            <ul className="list">
              {chats.map((chat) => {
                const title = chatTitle(chat);
                const [count, range] = splitAtSeparator(meta(chat));
                // A chat whose "which one is you" was never answered resumes at that step.
                const href = routeHref(
                  chat.meAnswered ? { name: 'overview', chatId: chat.id } : { name: 'who', chatId: chat.id },
                );
                return (
                  <li key={chat.id} className="chat-item">
                    <a className="row" href={href}>
                      <span className="row__lead" aria-hidden="true">
                        {initial(title)}
                      </span>
                      <span className="row__body">
                        <span className="chat-item__name">
                          <span className="row__title">{title}</span>
                          {chat.sample && <span className="badge">{t('chats.sample')}</span>}
                        </span>
                        <span className="row__meta num">
                          {count}
                          <span className="nowrap">{range}</span>
                        </span>
                      </span>
                      <span className="row__trail">
                        <Icon name="chevron" />
                      </span>
                    </a>
                    <button
                      className="icon-btn chat-item__delete"
                      type="button"
                      aria-label={`${t('chats.delete')}: ${title}`}
                      aria-haspopup="dialog"
                      onClick={() => setDoomed(chat)}
                    >
                      <Icon name="trash" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <InlineNote>{t('chats.local')}</InlineNote>
          </>
        )}
      </div>

      <Sheet
        open={doomed !== null}
        variant="dialog"
        title={t('chats.delete.title')}
        busy={deleting}
        onClose={() => setDoomed(null)}
        actions={
          <>
            <Button block onClick={() => setDoomed(null)} disabled={deleting} autoFocus>
              {t('chats.delete.no')}
            </Button>
            <Button variant="danger" block onClick={() => void confirmDelete()} busy={deleting}>
              {t('chats.delete.yes')}
            </Button>
          </>
        }
      >
        <p>{t('chats.delete.body')}</p>
      </Sheet>
    </Page>
  );
}
