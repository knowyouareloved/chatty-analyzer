import { useCallback, useEffect, useState } from 'react';
import { prepareRequest } from '../flows/narrativeRequest';
import { useI18n, type Key } from '../i18n';
import { Written } from '../narrative/Written';
import { useRunner, useRunState } from '../narrator/RunnerContext';
import { requestText, type FailureCode, type RunState } from '../narrator/runner';
import { chatTitle, isolate } from '../overview/chatNames';
import { navigate, routeHref, type Route } from '../router';
import { useServices } from '../services';
import { InlineNote } from '../shell/Promise';
import { Page } from '../shell/Page';
import { consentCovers, type ChatRecord, type NarrativeRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Progress, Steps, type Step } from '../ui/Progress';
import { Sheet } from '../ui/Sheet';

/** Why the written report cannot be offered right now, or that it can. */
export type Availability = 'checking' | 'ready' | 'unset' | 'offline' | 'down';

const OFF_REASON: Record<Exclude<Availability, 'checking' | 'ready'>, Key> = {
  unset: 'narr.off.unset',
  offline: 'narr.off.offline',
  down: 'narr.off.down',
};

const ERROR_WORDS: Record<FailureCode, { title: Key; body: Key }> = {
  bad_request: { title: 'narr.err.bad_request.title', body: 'narr.err.bad_request.body' },
  too_large: { title: 'narr.err.too_large.title', body: 'narr.err.too_large.body' },
  rate_limited: { title: 'narr.err.rate_limited.title', body: 'narr.err.rate_limited.body' },
  budget_exhausted: { title: 'narr.err.budget_exhausted.title', body: 'narr.err.budget_exhausted.body' },
  upstream_failed: { title: 'narr.err.upstream_failed.title', body: 'narr.err.upstream_failed.body' },
  refused: { title: 'narr.err.refused.title', body: 'narr.err.refused.body' },
  origin_not_allowed: { title: 'narr.err.origin_not_allowed.title', body: 'narr.err.origin_not_allowed.body' },
  network: { title: 'narr.err.network.title', body: 'narr.err.network.body' },
  timeout: { title: 'narr.err.timeout.title', body: 'narr.err.timeout.body' },
  unreadable: { title: 'narr.err.unreadable.title', body: 'narr.err.unreadable.body' },
  nothing_left: { title: 'narr.err.nothing_left.title', body: 'narr.err.nothing_left.body' },
  not_saved: { title: 'narr.err.not_saved.title', body: 'narr.err.not_saved.body' },
};

/** Trying again cannot help with these: the same request would get the same answer. */
const NO_RETRY: ReadonlySet<FailureCode> = new Set(['too_large', 'refused', 'origin_not_allowed']);

/** Whole minutes still to wait before trying again, rounded up; 0 when no wait (is left). */
export function minutesLeft(failedAt: number, retryAfterS: number | undefined, now: number): number {
  if (!retryAfterS) return 0;
  const left = failedAt + retryAfterS * 1000 - now;
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * Whether the narrator can be asked. This is the only place the health check is made, and
 * only when `enabled`: it runs when this screen is offering to write, never on the overview.
 * The check carries nothing about the chat.
 */
function useAvailability(enabled: boolean): { availability: Availability; check: () => void } {
  const { narrator } = useServices();
  const [availability, setAvailability] = useState<Availability>(narrator ? 'checking' : 'unset');
  const [round, setRound] = useState(0);
  const check = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    if (!narrator) {
      setAvailability('unset');
      return;
    }
    if (!enabled) return;
    if (!online()) {
      setAvailability('offline');
      return;
    }
    const stop = new AbortController();
    let alive = true;
    setAvailability('checking');
    void narrator.health(stop.signal).then((ok) => {
      if (alive) setAvailability(ok ? 'ready' : online() ? 'down' : 'offline');
    });
    return () => {
      alive = false;
      stop.abort();
    };
  }, [narrator, enabled, round]);

  // Going offline or coming back changes the answer without anyone pressing "check again".
  useEffect(() => {
    if (!narrator || !enabled) return;
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [narrator, enabled, check]);

  return { availability, check };
}

function Sending({ run, title, onStop }: { run: Extract<RunState, { state: 'sending' }>; title: string; onStop: () => void }) {
  const { t } = useI18n();
  const order = ['send', 'write', 'check'] as const;
  const labels: Record<(typeof order)[number], Key> = {
    send: 'narr.sending.step.send',
    write: 'narr.sending.step.write',
    check: 'narr.sending.step.check',
  };
  const at = order.indexOf(run.step);
  const steps: Step[] = order.map((step, i) => ({ key: step, label: t(labels[step]), state: i < at ? 'done' : i === at ? 'current' : 'waiting' }));
  return (
    <>
      <Progress label={title} />
      <div aria-live="polite">
        <Steps steps={steps} />
      </div>
      <InlineNote>{t('narr.sending.note')}</InlineNote>
      <Button variant="quiet" block onClick={onStop}>
        {t('narr.sending.stop')}
      </Button>
    </>
  );
}

function Failed({ run, onRetry, busy }: { run: Extract<RunState, { state: 'failed' }>; onRetry: () => void; busy: boolean }) {
  const { t, f } = useI18n();
  const words = ERROR_WORDS[run.code];
  const [now, setNow] = useState(() => Date.now());
  const wait = minutesLeft(run.at, run.retryAfterS, now);
  useEffect(() => {
    if (wait === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [wait]);
  return (
    <>
      <div data-error={run.code}>
        <Banner tone="bad" title={t(words.title)}>
          {t(words.body)}
        </Banner>
      </div>
      {!NO_RETRY.has(run.code) && (
        <>
          {wait > 0 && (
            <p className="muted num" id="retry-wait">
              {wait === 1 ? t('narr.err.retry_in.one') : t('narr.err.retry_in', { n: f.int(wait) })}
            </p>
          )}
          <Button block onClick={onRetry} disabled={wait > 0} busy={busy} describedBy={wait > 0 ? 'retry-wait' : undefined}>
            {t('narr.err.retry')}
          </Button>
        </>
      )}
    </>
  );
}

type Stored = { state: 'loading' } | { state: 'loaded'; record: NarrativeRecord | null };

/**
 * The written report's own screen (PRODUCT.md 8.9 to 8.13): the offer, why it is not
 * available, the wait, what went wrong, or the text itself. Nothing is sent from here except
 * the availability check; the request itself goes out only from the consent screen's "agree"
 * (or from "try again", and then only if the stored agreement covers the very same text).
 */
export function Narrative({ chat }: { chat: ChatRecord }) {
  const { t, f, lang } = useI18n();
  const services = useServices();
  const { storage, narrator } = services;
  const runner = useRunner();
  const run = useRunState(chat.id);
  const [stored, setStored] = useState<Stored>({ state: 'loading' });
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let alive = true;
    storage
      .getNarrative(chat.id)
      .then((record) => {
        if (alive) setStored({ state: 'loaded', record: record ?? null });
      })
      .catch(() => {
        if (alive) setStored({ state: 'loaded', record: null });
      });
    return () => {
      alive = false;
    };
  }, [storage, chat.id]);

  const record = run.state === 'done' ? run.record : stored.state === 'loaded' ? stored.record : null;
  const busy = run.state === 'sending' || run.state === 'failed';
  const offering = stored.state === 'loaded' && !busy && !record;
  const { availability, check } = useAvailability(offering);

  const name = chatTitle(chat);
  const who = t('overview.heading', { name });
  const back: Route = { name: 'overview', chatId: chat.id };
  const consent = routeHref({ name: 'consent', chatId: chat.id });

  async function retry() {
    if (!runner) return;
    setRetrying(true);
    try {
      const agreed = await storage.getConsent(chat.id);
      const request = agreed ? await prepareRequest(services, chat, lang, agreed.sendNames) : null;
      // Only the very text that was agreed to may go again without asking.
      if (agreed && request && consentCovers(agreed, requestText(request))) {
        void runner.start(chat.id, request, { sendNames: agreed.sendNames, remember: true });
      } else {
        runner.clear(chat.id);
        navigate({ name: 'consent', chatId: chat.id });
      }
    } catch {
      runner.clear(chat.id);
      navigate({ name: 'consent', chatId: chat.id });
    } finally {
      setRetrying(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await storage.deleteNarrative(chat.id);
      runner?.clear(chat.id);
      setStored({ state: 'loaded', record: null });
      setDeleted(true);
    } finally {
      setDeleting(false);
      setAsking(false);
    }
  }

  if (stored.state === 'loading') {
    return (
      <Page title={t('narr.title')} nav="overview" back={back}>
        <p className="visually-hidden" role="status">
          {t('loading')}
        </p>
      </Page>
    );
  }

  const showing = record && run.state !== 'sending' && run.state !== 'failed';
  // The model's headline heads the screen only while its text is what the screen shows.
  const heading =
    run.state === 'sending' ? t('narr.sending.title') : showing && !record.headlineDropped && record.narrative.headline ? record.narrative.headline : t('narr.title');

  return (
    <Page title={`${t('narr.title')} · ${t('overview.heading', { name: isolate(name) })}`} nav="overview" back={back}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-narrative={showing ? 'done' : run.state === 'idle' || run.state === 'done' ? availability : run.state}>
        <div className="page-head">
          <p className="mono muted">{showing ? t('narr.made', { date: f.date(new Date(record.createdAt).toISOString()) }) : who}</p>
          <h1 lang={showing && heading === record.narrative.headline ? record.narrative.lang : undefined}>{heading}</h1>
        </div>

        {run.state === 'sending' && <Sending run={run} title={heading} onStop={() => runner?.stop(chat.id)} />}

        {run.state === 'failed' && <Failed run={run} onRetry={() => void retry()} busy={retrying} />}
        {run.state === 'failed' && stored.record && (
          // A new attempt failed, but the report written before is still on the device.
          <Button variant="quiet" block onClick={() => runner?.clear(chat.id)}>
            {t('narr.open')}
          </Button>
        )}

        {showing && (
          <>
            <Written record={record} themName={name} />
            <div className="answer">
              {narrator && (
                <a className="btn" href={consent}>
                  {t('narr.again')}
                </a>
              )}
              <button className="btn btn--quiet" type="button" aria-haspopup="dialog" onClick={() => setAsking(true)}>
                {t('narr.delete')}
              </button>
            </div>
          </>
        )}

        {offering && (
          <>
            {deleted && <Banner tone="good" title={t('narr.delete.done')} />}
            {run.state === 'stopped' && <Banner>{t('narr.sending.stopped')}</Banner>}
            <p className="lead">{t('narr.pitch')}</p>
            {availability === 'ready' && (
              <>
                <InlineNote>{t('narr.pitch.first')}</InlineNote>
                <Button variant="primary" block href={consent}>
                  {t('narr.go')}
                </Button>
              </>
            )}
            {availability === 'checking' && (
              <p className="muted" role="status">
                {t('narr.checking')}
              </p>
            )}
            {(availability === 'unset' || availability === 'offline' || availability === 'down') && (
              <>
                <Banner title={t('narr.off.title')}>{t(OFF_REASON[availability])}</Banner>
                {availability !== 'unset' && (
                  <Button block onClick={check}>
                    {t('narr.off.check')}
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </div>

      <Sheet
        open={asking}
        variant="dialog"
        title={t('narr.delete.title')}
        busy={deleting}
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button block onClick={() => setAsking(false)} disabled={deleting} autoFocus>
              {t('narr.delete.no')}
            </Button>
            <Button variant="danger" block onClick={() => void remove()} busy={deleting}>
              {t('narr.delete.yes')}
            </Button>
          </>
        }
      >
        <p>{t('narr.delete.body')}</p>
      </Sheet>
    </Page>
  );
}
