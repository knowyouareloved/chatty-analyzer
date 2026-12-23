import { useEffect, useRef, useState, type FormEvent } from 'react';
import { answerWho } from '../flows/answerWho';
import { describeProblem, type ImportProblem } from '../flows/importChat';
import { useI18n } from '../i18n';
import { navigate } from '../router';
import { useRunner } from '../narrator/RunnerContext';
import { useDesk } from '../reply/DeskContext';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import type { ChatRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ChoiceGroup } from '../ui/Choice';
import { SegmentedChoice } from '../ui/SegmentedChoice';

/**
 * "Which one is you" (PRODUCT.md 6.4): two rows, most active first, nothing preselected unless
 * the file told whose export it is. If the parser could not decide the day/month order, the
 * same screen asks that too, preselected to the parser's guess.
 */
export function Who({ chat }: { chat: ChatRecord }) {
  const { t, f } = useI18n();
  const services = useServices();
  const session = useSession();
  const runner = useRunner();
  const desk = useDesk();
  const [me, setMe] = useState<string | null>(chat.me ?? chat.owner ?? null);
  const [dateOrder, setDateOrder] = useState<'dmy' | 'mdy'>(chat.dateOrder === 'mdy' ? 'mdy' : 'dmy');
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState<ImportProblem | null>(null);
  const [working, setWorking] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  /** They were here before, and an answer that rests on the first one goes with it. */
  const again = chat.meAnswered;
  const askDates = !chat.dateOrderDecided && chat.dateOrder !== 'ymd';

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (me === null) {
      setMissing(true);
      form.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      return;
    }
    // The same answer once more changes nothing, so nothing is counted again or deleted.
    if (again && me === chat.me && !askDates) return navigate({ name: 'overview', chatId: chat.id }, { replace: true });
    setWorking(true);
    setFailed(null);
    try {
      // A report being written, or replies, rest on the old answer: they are abandoned before the recount,
      // so they cannot arrive afterwards and say "you" about the other person.
      runner?.forget(chat.id);
      desk.forget(chat.id);
      const next = await answerWho(services, chat, me, askDates ? dateOrder : undefined);
      await session.setSetting('lastChatId', next.id);
      await session.refreshChats();
      navigate({ name: 'overview', chatId: next.id }, { replace: true });
    } catch (error) {
      // Changed in another tab: what is stored now is what the next press works from.
      await session.refreshChats().catch(() => undefined);
      if (alive.current) setFailed(describeProblem(error));
    } finally {
      if (alive.current) setWorking(false);
    }
  }

  return (
    <Page title={t('me.title')} back={again ? { name: 'overview', chatId: chat.id } : { name: 'chats' }}>
      <form
        ref={form}
        id="who-form"
        className="stack"
        style={{ '--gap': 'var(--space-6)' } as React.CSSProperties}
        onSubmit={onSubmit}
        noValidate
      >
        <div className="page-head">
          <h1>{t('me.title')}</h1>
          <p className="muted">{t('me.lead')}</p>
          {again && <p className="muted">{t('me.again')}</p>}
        </div>

        {failed && <Banner tone="bad" title={t(failed.title, failed.params)}>{failed.body && t(failed.body, failed.params)}</Banner>}

        {chat.linesUnparsed > 0 && (
          <Banner>
            {chat.linesUnparsed === 1 ? t('progress.skipped.one') : t('progress.skipped', { n: f.int(chat.linesUnparsed) })}
          </Banner>
        )}

        <div className="stack stack--tight">
          <ChoiceGroup
            legend={t('me.title')}
            options={chat.participants.map((p) => ({
              value: p.name,
              title: p.name,
              meta: p.count === 1 ? t('me.count.one') : t('me.count', { n: f.int(p.count) }),
            }))}
            value={me}
            onChange={(value) => {
              setMe(value);
              setMissing(false);
            }}
          />
          {chat.me === null && chat.owner !== undefined && <p className="small muted">{t('me.owner')}</p>}
          {missing && me === null && (
            <p className="field__error" role="alert">
              {t('me.error')}
            </p>
          )}
        </div>

        {askDates && (
          <div className="stack" style={{ '--gap': 'var(--space-3)' } as React.CSSProperties}>
            <div className="page-head">
              <h2 id="dates-title">{t('dates.title')}</h2>
              <p className="muted small">{t('dates.lead')}</p>
            </div>
            <SegmentedChoice
              labelledBy="dates-title"
              options={[
                { value: 'dmy', label: t('dates.dmy') },
                { value: 'mdy', label: t('dates.mdy') },
              ]}
              value={dateOrder}
              onChange={setDateOrder}
            />
          </div>
        )}
      </form>
      <div className="page__footer">
        <Button variant="primary" block type="submit" form="who-form" busy={working}>
          {t('me.go')}
        </Button>
      </div>
    </Page>
  );
}
