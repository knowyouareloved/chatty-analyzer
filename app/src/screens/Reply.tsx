import { useEffect, useRef, useState, type FormEvent } from 'react';
import { REPLY_LIMITS, STYLE_MIN_MESSAGES, VIBES, type Vibe } from '../core';
import { useI18n, type Key } from '../i18n';
import { Message } from '../narrative/Message';
import { sentTo } from '../narrator/client';
import { useAvailability, type Availability } from '../narrator/useAvailability';
import { chatTitle, initial } from '../overview/chatNames';
import { useDesk, useDeskState } from '../reply/DeskContext';
import type { Looked } from '../reply/desk';
import { vibeWords } from '../reply/words';
import { navigate, routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { SampleNote } from '../shell/SampleNote';
import type { ChatRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';

/** Length as the core counts it: characters a person would count, not UTF-16 units. */
const lengthOf = (text: string) => Array.from(text).length;

export const OFF_WORDS: Record<Exclude<Availability, 'checking' | 'ready'>, Key> = {
  unset: 'reply.off.unset',
  offline: 'reply.off.offline',
  down: 'reply.off.down',
};

/** The chat a message is taken to be from until the user says otherwise: the one they last had
 *  open, or else the newest whose "which one is you" is answered. */
export function likelyChat(chats: readonly ChatRecord[], lastChatId: string | undefined): ChatRecord | null {
  const usable = chats.filter((c) => c.meAnswered && c.me !== null);
  return usable.find((c) => c.id === lastChatId) ?? usable[0] ?? null;
}

/** How many text messages of the reader's own RUMU has to learn from, from the stored counts. */
function useOwnMessages(chat: ChatRecord | null): number | null {
  const { storage } = useServices();
  const [n, setN] = useState<number | null>(null);
  const id = chat?.id;
  const me = chat?.me;
  useEffect(() => {
    setN(null);
    if (!id) return;
    let alive = true;
    storage
      .getStats(id)
      .then((record) => {
        if (alive && record) setN(record.stats.totals.text[record.stats.people.B === me ? 'B' : 'A'] ?? 0);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [storage, id, me]);
  return n;
}

/**
 * The reply helper, first step (PRODUCT.md 9.2): whose chat, their message, how to sound. The
 * button works everything out on this device and decides where to go: the stop coach, the
 * preview, or (with a standing agreement) straight to the replies. Without a service the same
 * button shows what the chat itself says, so the screen is never a dead end.
 */
export function Reply() {
  const { t, f, lang } = useI18n();
  const session = useSession();
  const { storage, narrator } = useServices();
  const desk = useDesk();
  const { draft, answer } = useDeskState();
  const { availability, check } = useAvailability('replies', true);
  const [error, setError] = useState<Key | null>(null);
  const [noteError, setNoteError] = useState(false);
  const [noteOpen, setNoteOpen] = useState(draft.note !== '');
  const [choosing, setChoosing] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<Key | null>(null);
  const [skips, setSkips] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const likely = likelyChat(session.chats, session.settings.lastChatId);
  const known = session.chats.find((c) => c.id === draft.chatId && c.me !== null) ?? null;
  useEffect(() => {
    if (!draft.picked && likely && draft.chatId !== likely.id) desk.edit({ chatId: likely.id });
    // A chat deleted in another tab cannot stay chosen.
    else if (draft.chatId !== null && !known && draft.chatId !== likely?.id) desk.edit({ chatId: null, picked: false });
  }, [desk, draft.picked, draft.chatId, likely, known]);

  // "See what is sent" is only worth a button where the page is otherwise skipped.
  useEffect(() => {
    let current = true;
    setSkips(false);
    if (known) {
      void storage.getReplyConsent(known.id).then((record) => current && setSkips(narrator !== null && record?.to === sentTo(narrator)), () => undefined);
    }
    return () => {
      current = false;
    };
  }, [storage, narrator, known]);

  const [earlier, setEarlier] = useState(false);
  useEffect(() => {
    let current = true;
    void storage.listReplies().then((all) => current && setEarlier(all.length > 0), () => undefined);
    return () => {
      current = false;
    };
  }, [storage]);

  const own = useOwnMessages(known);
  const canSend = availability === 'ready' || availability === 'checking';
  const hasStyle = known !== null && (own === null || own >= STYLE_MIN_MESSAGES);

  function focusMessage() {
    form.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }

  async function go(options: { show?: boolean; silence?: boolean } = {}) {
    if (working) return;
    setProblem(null);
    if (!options.silence) {
      const problem: Key | null = draft.text.trim() === '' ? 'reply.message.empty' : lengthOf(draft.text) > REPLY_LIMITS.incoming ? 'reply.message.long' : null;
      setError(problem);
      const long = lengthOf(draft.note) > REPLY_LIMITS.note;
      setNoteError(long);
      if (problem) return focusMessage();
      if (long) return;
    }
    setWorking(true);
    let looked: Looked;
    try {
      looked = await desk.look(known, { lang, canSend, ...options });
    } finally {
      if (alive.current) setWorking(false);
    }
    // They went somewhere else while this was being worked out: do not pull them back.
    if (!alive.current) return;
    switch (looked) {
      case 'preview':
        return navigate({ name: 'reply', step: 'send' });
      case 'send':
        void desk.send(known, { kind: 'standing' });
        return navigate({ name: 'reply', step: 'options' });
      case 'stop':
      case 'local':
      case 'busy':
        return navigate({ name: 'reply', step: 'options' });
      case 'gone':
        await session.refreshChats();
        return setProblem('err.read.title');
      case 'failed':
        return setProblem('err.read.title');
      case 'late':
        return;
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void go();
  }

  const usable = session.chats.filter((c) => c.meAnswered && c.me !== null);
  const chatMeta = !known
    ? t('reply.chat.none.meta')
    : own === null
      ? ''
      : own >= STYLE_MIN_MESSAGES
        ? t('reply.chat.meta', { n: f.int(own) })
        : own === 1
          ? t('reply.chat.thin.one')
          : t('reply.chat.thin', { n: f.int(own) });

  return (
    <Page title={t('reply.title')} nav="reply">
      <form ref={form} className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} onSubmit={onSubmit} noValidate data-reply={availability}>
        <div className="page-head">
          <h1>{t('reply.title')}</h1>
          <p className="muted">{t('reply.lead')}</p>
        </div>
        {known && <SampleNote chat={known} />}

        {(availability === 'unset' || availability === 'offline' || availability === 'down') && (
          <Banner title={t('reply.off.title')}>
            {t(OFF_WORDS[availability])}
            {availability !== 'unset' && (
              <button className="quiet-link" type="button" onClick={check}>
                {t('narr.off.check')}
              </button>
            )}
          </Banner>
        )}
        {problem && <Banner tone="bad" title={t(problem)} />}

        {usable.length > 0 && (
          <div className="stack stack--tight">
            <p className="field__label" id="reply-chat">
              {t('reply.chat.label')}
            </p>
            <div className="list">
              <button className="row" type="button" aria-haspopup="dialog" aria-describedby="reply-chat" onClick={() => setChoosing(true)} data-chat={known?.id ?? ''}>
                <span className="row__lead" aria-hidden="true">
                  {known ? initial(chatTitle(known)) : <Icon name="person" />}
                </span>
                <span className="row__body">
                  <span className="row__title">{known ? chatTitle(known) : t('reply.chat.none')}</span>
                  <span className="row__meta">{chatMeta}</span>
                </span>
                <span className="row__trail">
                  {t('reply.chat.change')}
                  <Icon name="chevron" />
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="stack stack--tight">
          <Field
            label={t('reply.message.label')}
            hint={t('reply.message.hint')}
            error={error ? t(error, { n: f.int(REPLY_LIMITS.incoming) }) : undefined}
            value={draft.text}
            onChange={(text) => {
              setError(null);
              desk.edit({ text });
            }}
            multiline
            words
            rows={3}
          />
          <div className="links">
          <a className="quiet-link" href={routeHref({ name: 'reply', step: 'picture' })}>
            <Icon name="image" />
            {t('reply.shot.open')}
          </a>
          {known && draft.text.trim() === '' && (
            <button className="quiet-link" type="button" onClick={() => void go({ silence: true })}>
              <Icon name="pause" />
              {t('reply.quiet.open')}
            </button>
          )}
          {!noteOpen && (
            <button className="quiet-link" type="button" onClick={() => setNoteOpen(true)}>
              <Icon name="plus" />
              {t('reply.note.open')}
            </button>
          )}
          </div>
        </div>

        {noteOpen && (
          <Field
            label={t('reply.note.label')}
            hint={t('reply.note.hint')}
            error={noteError ? t('reply.note.long', { n: f.int(REPLY_LIMITS.note) }) : undefined}
            value={draft.note}
            onChange={(note) => {
              setNoteError(false);
              desk.edit({ note });
            }}
          />
        )}

        {draft.before.length > 0 && (
          <section className="card" aria-labelledby="reply-before">
            <div className="part__head">
              <h2 className="card__title" id="reply-before">
                {t('reply.before.label')}
              </h2>
              <Button small variant="quiet" onClick={() => desk.edit({ before: [] })}>
                {t('reply.before.clear')}
              </Button>
            </div>
            <div className="stack">
              {draft.before.map((line, i) => (
                <Message key={i} sender={line.sender} themName={known ? chatTitle(known) : t('common.them')} when="" text={line.text} />
              ))}
            </div>
          </section>
        )}

        <fieldset className="tones">
          <legend className="field__label">{t('reply.vibe.label')}</legend>
          {VIBES.map((vibe: Vibe) => {
            const words = vibeWords(vibe, hasStyle);
            return (
              <label className="choice" key={vibe}>
                <input type="radio" name="vibe" value={vibe} checked={draft.vibe === vibe} onChange={() => desk.edit({ vibe })} />
                <span className="choice__body">
                  <span className="choice__title">{t(words.title)}</span>
                  <span className="choice__meta">{t(words.meta)}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className="stack stack--tight">
          <Button variant="primary" block type="submit" busy={working}>
            {canSend ? t('reply.go') : t('reply.go.local')}
          </Button>
          {skips && canSend && (
            <Button variant="quiet" block onClick={() => void go({ show: true })}>
              {t('reply.see')}
            </Button>
          )}
          {working && (
            <p className="small muted" role="status">
              {t('reply.reading')}
            </p>
          )}
          {earlier && (
            <a className="quiet-link" href={routeHref({ name: 'history' })}>
              <Icon name="history" />
              {t('history.open')}
            </a>
          )}
          {answer.state === 'sending' && (
            <Button block href={routeHref({ name: 'reply', step: 'options' })}>
              {t('reply.wait.title')}
            </Button>
          )}
        </div>
      </form>

      <Sheet open={choosing} title={t('reply.chat.title')} onClose={() => setChoosing(false)}>
        <ul className="list">
          {[...usable, null].map((chat) => (
            <li key={chat?.id ?? 'none'}>
              <button
                className="row"
                type="button"
                aria-current={(chat?.id ?? null) === (known?.id ?? null) ? 'true' : undefined}
                onClick={() => {
                  desk.edit({ chatId: chat?.id ?? null, picked: true });
                  setChoosing(false);
                }}
              >
                <span className="row__body">
                  <span className="row__title">{chat ? chatTitle(chat) : t('reply.chat.none')}</span>
                  <span className="row__meta">
                    {chat ? (chat.messageCount === 1 ? t('me.count.one') : t('me.count', { n: f.int(chat.messageCount) })) : t('reply.chat.none.meta')}
                  </span>
                </span>
                {(chat?.id ?? null) === (known?.id ?? null) && (
                  <span className="row__trail">
                    <Icon name="check" />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </Page>
  );
}
