import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { Message } from '../narrative/Message';
import { chatTitle } from '../overview/chatNames';
import { useDesk } from '../reply/DeskContext';
import { Draft } from '../reply/Draft';
import { Sent } from '../reply/Sent';
import { navigate } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import type { ReplyRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { NotFound } from './NotFound';

/** One kept set of replies, as it was when it was made. */
export function HistoryItem({ id }: { id: string }) {
  const { t, f } = useI18n();
  const { storage } = useServices();
  const session = useSession();
  const desk = useDesk();
  const [record, setRecord] = useState<ReplyRecord | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    storage
      .getReply(id)
      .then((found) => alive && setRecord(found ?? null))
      .catch(() => alive && setRecord(null));
    return () => {
      alive = false;
    };
  }, [storage, id]);

  if (record === null) return <NotFound />;
  if (record === undefined) {
    return (
      <Page title={t('history.title')} back={{ name: 'history' }}>
        <p className="visually-hidden" role="status">
          {t('loading')}
        </p>
      </Page>
    );
  }

  const chat = session.chats.find((c) => c.id === record.chatId) ?? null;
  const name = chat ? chatTitle(chat) : t('common.them');
  const n = record.options.length;
  const title = n === 1 ? t('reply.options.title.one') : n === 2 ? t('reply.options.title.two') : t('reply.options.title');

  function reuse(from: ReplyRecord) {
    desk.edit({ chatId: chat?.id ?? null, picked: true, text: from.request.incoming.text, note: from.request.note ?? '', vibe: from.request.vibe, before: [] });
    navigate({ name: 'reply', step: 'write' });
  }

  async function remove() {
    setBusy(true);
    try {
      await storage.deleteReply(id);
      desk.drop(id);
      navigate({ name: 'history' }, { replace: true });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  return (
    <Page title={title} back={{ name: 'history' }}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-history-item={id}>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="muted">{t('history.seen', { date: f.day(record.createdAt) })}</p>
        </div>
        {failed && <Banner tone="bad" title={t('settings.delete.fail')} />}
        <Message sender="them" themName={name} when="" text={record.request.incoming.text} />
        <p className="small muted">{t('reply.options.miss')}</p>
        <ol className="stack drafts" role="list">
          {record.options.map((option, i) => (
            <Draft key={option.text} option={option} number={i + 1} record={record} name={name} onRecord={setRecord} />
          ))}
        </ol>
        <Sent request={record.request} name={name} />
        <Button block onClick={() => reuse(record)}>
          <Icon name="reply" />
          {t('history.reuse')}
        </Button>
        <Button variant="quiet" block onClick={() => setAsking(true)}>
          {t('history.delete')}
        </Button>
      </div>
      <Sheet
        open={asking}
        variant="dialog"
        title={t('history.delete.title')}
        busy={busy}
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button block onClick={() => setAsking(false)} disabled={busy} autoFocus>
              {t('history.delete.no')}
            </Button>
            <Button variant="danger" block onClick={() => void remove()} busy={busy}>
              {t('history.delete.yes')}
            </Button>
          </>
        }
      >
        <p>{t('history.delete.body')}</p>
      </Sheet>
    </Page>
  );
}
