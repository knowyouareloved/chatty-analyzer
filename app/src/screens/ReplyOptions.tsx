import { useEffect, useState } from 'react';
import { REPLY_LIMITS, VIBES, type ReplyRequest } from '../core';
import { useI18n, type Key } from '../i18n';
import { Message } from '../narrative/Message';
import { useWait } from '../narrator/useWait';
import { useAvailability } from '../narrator/useAvailability';
import { chatTitle } from '../overview/chatNames';
import { useDesk, useDeskState } from '../reply/DeskContext';
import type { Answer } from '../reply/desk';
import { Draft } from '../reply/Draft';
import { Local } from '../reply/Local';
import { RawRequest, RequestParts } from '../reply/Parts';
import { sameContent } from '../reply/parts';
import { StopCoach } from '../reply/StopCoach';
import { FAILURE_WORDS, REJECT_WORDS, vibeWords } from '../reply/words';
import { navigate, type Route } from '../router';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Progress, Steps, type Step } from '../ui/Progress';
import { OFF_WORDS } from './Reply';

const BACK: Route = { name: 'reply', step: 'write' };
/** Asking the same thing again cannot help with these. */
const NO_RETRY: ReadonlySet<string> = new Set(['too_large', 'refused', 'origin_not_allowed', 'bad_request']);

/** The replies already shown for this message, for the next request to stay clear of: the ones
 *  sent along before and the ones just shown, the latest that fit. */
export function alreadyShown(answer: Answer): string[] {
  if (answer.state === 'failed' || answer.state === 'stopped') return [...(answer.request.avoid ?? [])];
  if (answer.state !== 'done') return [];
  return [...(answer.record.request.avoid ?? []), ...answer.record.options.map((o) => o.text)].slice(-REPLY_LIMITS.avoid);
}

function Waiting({ step, title, onStop }: { step: 'send' | 'write' | 'check'; title: string; onStop: () => void }) {
  const { t } = useI18n();
  const order = ['send', 'write', 'check'] as const;
  const labels: Record<(typeof order)[number], Key> = { send: 'narr.sending.step.send', write: 'narr.sending.step.write', check: 'reply.wait.check' };
  const at = order.indexOf(step);
  const steps: Step[] = order.map((s, i) => ({ key: s, label: t(labels[s]), state: i < at ? 'done' : i === at ? 'current' : 'waiting' }));
  return (
    <>
      <Progress label={title} />
      <div aria-live="polite">
        <Steps steps={steps} />
      </div>
      <p className="small muted">{t('reply.wait.note')}</p>
      <Button variant="quiet" block onClick={onStop}>
        {t('narr.sending.stop')}
      </Button>
    </>
  );
}

/**
 * The answer (PRODUCT.md 9.3, 9.6, 9.8): the wait, three drafts, why there are none, or what
 * the chat itself shows. Only what passed the check on this device is ever on this screen.
 */
export function ReplyOptions() {
  const { t, f, lang } = useI18n();
  const session = useSession();
  const desk = useDesk();
  const { draft, answer } = useDeskState();
  const [asking, setAsking] = useState(false);
  const { availability, check } = useAvailability('replies', answer.state === 'local' && !answer.silence);
  const failed = answer.state === 'failed' ? answer : null;
  const wait = useWait(failed?.at ?? 0, failed?.retryAfterS);

  const nothing = answer.state === 'none';
  useEffect(() => {
    if (nothing) navigate(BACK, { replace: true });
  }, [nothing]);
  if (nothing) return null;

  const chat = session.chats.find((c) => c.id === draft.chatId) ?? null;
  const name = chat ? chatTitle(chat) : t('common.them');
  const sent = answer.state === 'done' ? answer.record.request : 'request' in answer ? answer.request : null;

  /** One more request for the same message: a new one with the tone chosen now. It goes without
   *  another preview only when its content is what was agreed to a moment ago. */
  async function again() {
    if (asking || !sent) return;
    setAsking(true);
    try {
      const looked = await desk.look(chat, { lang, canSend: true, avoid: alreadyShown(answer) });
      const next = desk.chosen();
      if (looked === 'send') void desk.send(chat, { kind: 'standing' });
      else if (looked === 'preview' && next && sameContent(sent, next)) void desk.send(chat, { kind: 'again', after: sent });
      else if (looked === 'preview') navigate({ name: 'reply', step: 'send' });
      else if (looked === 'gone' || looked === 'failed') navigate(BACK, { replace: true });
    } finally {
      setAsking(false);
    }
  }

  const askAgain = (label: string) => (
    <section className="stack" style={{ '--gap': 'var(--space-3)' } as React.CSSProperties} aria-labelledby="again">
      <h2 className="card__title" id="again">
        {t('reply.options.again')}
      </h2>
      <p className="small muted">{t('reply.options.again.meta')}</p>
      <fieldset className="tones">
        <legend className="field__label">{t('reply.vibe.label')}</legend>
        {VIBES.map((vibe) => {
          const words = vibeWords(vibe, sent?.style !== undefined);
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
      {wait > 0 && (
        <p className="muted num" id="retry-wait">
          {wait === 1 ? t('narr.err.retry_in.one') : t('narr.err.retry_in', { n: f.int(wait) })}
        </p>
      )}
      <Button variant="primary" block onClick={() => void again()} busy={asking} disabled={wait > 0} describedBy={wait > 0 ? 'retry-wait' : undefined}>
        {label}
      </Button>
    </section>
  );

  if (answer.state === 'stop') {
    const { state: _state, ...stop } = answer;
    return (
      <Page title={t('reply.stop.label')} nav="reply" back={BACK}>
        <StopCoach {...stop} />
      </Page>
    );
  }

  const count = answer.state === 'done' ? answer.record.options.length : 0;
  const titles: Record<Exclude<Answer['state'], 'none' | 'stop'>, string> = {
    sending: t('reply.wait.title'),
    stopped: t('reply.title'),
    failed: answer.state === 'failed' ? t(FAILURE_WORDS[answer.code].title) : '',
    local: answer.state === 'local' && answer.silence ? t('reply.quiet.title') : t('reply.local.title'),
    done: count === 1 ? t('reply.options.title.one') : count === 2 ? t('reply.options.title.two') : t('reply.options.title'),
  };
  const title = titles[answer.state];
  const withheld = answer.state === 'done' ? answer.record.rejected : answer.state === 'failed' ? (answer.rejected ?? []) : [];
  const reasons = [...new Set(withheld.map((r) => r.reason))];

  const why = reasons.length > 0 && (
    <details className="rests" data-withheld={withheld.length}>
      <summary>
        {t('reply.options.why')}
        <Icon name="chevron" />
      </summary>
      <ul className="part__list">
        {reasons.map((reason) => (
          <li key={reason} data-reason={reason}>
            {t(REJECT_WORDS[reason])}
          </li>
        ))}
      </ul>
    </details>
  );

  return (
    <Page title={title} nav="reply" back={BACK}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-answer={answer.state}>
        <div className="page-head">
          <h1>{title}</h1>
          {answer.state === 'done' && <p className="muted">{t('reply.options.lead')}</p>}
          {answer.state === 'local' && <p className="muted">{answer.silence ? t('reply.quiet.body') : t('reply.local.lead')}</p>}
        </div>

        {sent && (
          <div data-to>
            <Message sender="them" themName={name} when="" text={sent.incoming.text} />
          </div>
        )}

        {answer.state === 'sending' && <Waiting step={answer.step} title={title} onStop={() => desk.stop()} />}

        {answer.state === 'stopped' && (
          <>
            <Banner>{t('narr.sending.stopped')}</Banner>
            {askAgain(t('narr.err.retry'))}
          </>
        )}

        {answer.state === 'failed' && (
          <>
            <div data-error={answer.code}>
              <Banner tone="bad">{t(FAILURE_WORDS[answer.code].body)}</Banner>
            </div>
            {why}
            {!NO_RETRY.has(answer.code) && askAgain(t('narr.err.retry'))}
          </>
        )}

        {answer.state === 'local' && (
          <>
            {!answer.silence && availability !== 'ready' && availability !== 'checking' && <Banner title={t('reply.off.title')}>{t(OFF_WORDS[availability])}</Banner>}
            {chat ? <Local prepared={answer.prepared} name={name} /> : <p className="muted">{t('reply.local.nochat')}</p>}
            {!answer.silence && (availability === 'offline' || availability === 'down') && (
              <Button block onClick={check}>
                {t('narr.off.check')}
              </Button>
            )}
          </>
        )}

        {answer.state === 'done' && (
          <>
            {!answer.kept && (
              <Banner tone="bad" title={t('reply.err.not_saved.title')}>
                {t('reply.err.not_saved.body')}
              </Banner>
            )}
            {withheld.length > 0 && (
              <div className="stack stack--tight">
                <p className="muted">{withheld.length === 1 ? t('reply.options.withheld.one') : t('reply.options.withheld', { n: f.int(withheld.length) })}</p>
                {why}
              </div>
            )}
            <ol className="stack drafts" role="list">
              {answer.record.options.map((option, i) => (
                <Draft key={option.text} option={option} number={i + 1} record={answer.record} name={name} onRecord={(record) => desk.update(record)} />
              ))}
            </ol>
            <p className="small muted">{t('reply.options.own')}</p>
            {askAgain(t('reply.options.again'))}
            <Button
              block
              onClick={() => {
                desk.edit({ text: '', note: '', before: [], out: { parts: draft.out.parts, moments: [] } });
                navigate(BACK);
              }}
            >
              {t('reply.options.new')}
            </Button>
            <Sent request={answer.record.request} name={name} />
          </>
        )}
      </div>
    </Page>
  );
}

/** What went, from the stored request itself: one line, and all of it behind "See exactly". */
export function Sent({ request, name }: { request: ReplyRequest; name: string }) {
  const { t, f } = useI18n();
  const n = request.moments?.length ?? 0;
  return (
    <details className="rests sent" data-sent-moments={n}>
      <summary>
        <span className="sent__what">{n === 0 ? t('reply.options.sent.none') : n === 1 ? t('reply.options.sent.one') : t('reply.options.sent', { n: f.int(n) })}</span> {t('reply.options.sent.see')}
        <Icon name="chevron" />
      </summary>
      <div className="stack">
        <RequestParts request={request} name={name} />
        <RawRequest request={request} />
      </div>
    </details>
  );
}

