import { useEffect, useState } from 'react';
import { HourlyChart } from '../charts/HourlyChart';
import { MonthlyChart } from '../charts/MonthlyChart';
import { THEM } from '../charts/series';
import { leaveNote, noteFor, type UpdateNote } from '../flows/bringIn';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { HeadlineTiles } from '../overview/HeadlineTiles';
import { ReplyEntry, ReportList } from '../overview/ReportList';
import { SafetyCard } from '../overview/SafetyCard';
import { routeHref } from '../router';
import { useStatsRecord } from '../report/useStatsRecord';
import { Page } from '../shell/Page';
import { SampleNote } from '../shell/SampleNote';
import type { ChatRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

/** The overview with no chat to show: what is missing and the one thing to do about it. */
export function OverviewEmpty() {
  const { t } = useI18n();
  return (
    <Page title={t('nav.overview')} nav="overview">
      <div className="empty">
        <Icon name="overview" />
        <h1 className="card__title">{t('overview.empty.title')}</h1>
        <p className="muted">{t('overview.empty.body')}</p>
        <Button variant="primary" href={routeHref({ name: 'import' })}>
          <Icon name="plus" />
          {t('chats.add')}
        </Button>
      </div>
    </Page>
  );
}

/** What adding a newer export did, once, on the overview it led to (PRODUCT.md 10.3). */
function UpdateBanner({ note }: { note: UpdateNote }) {
  const { t, f, join } = useI18n();
  const { added, already, changed } = note;
  const m = f.int(already);
  return (
    <Banner tone="good">
      {join(
        already > 0 && added === 0 ? t('merge.none', { m }) : added === 1 ? t('merge.done.one', { m }) : t('merge.done', { n: f.int(added), m }),
        ...(changed === 0 ? [] : [changed === 1 ? t('merge.changed.one') : t('merge.changed', { n: f.int(changed) })]),
      )}
    </Banner>
  );
}

/**
 * The honest read (PRODUCT.md 6.5). The order is fixed: safety card (if any flags), headline
 * numbers, messages per month, time of day, footnote, then the way into the full report and
 * the written one.
 */
export function Overview({ chat }: { chat: ChatRecord }) {
  const { t, f } = useI18n();
  const loaded = useStatsRecord(chat.id);
  const [note] = useState(() => noteFor(chat.id));
  // News is told once: leaving the overview is having read it.
  useEffect(() => () => leaveNote(null), []);

  if (loaded.state === 'loading') {
    return (
      <Page title={t('nav.overview')} nav="overview" wide>
        <p className="visually-hidden" role="status">
          {t('loading')}
        </p>
      </Page>
    );
  }

  if (loaded.state === 'missing') {
    return (
      <Page title={t('nav.overview')} nav="overview">
        <div className="stack">
          <h1>{t('nav.overview')}</h1>
          <Banner tone="bad" title={t('err.read.title')}>
            {t('err.read.body')}
          </Banner>
        </div>
      </Page>
    );
  }

  const { stats, flags } = loaded.record;
  const name = stats.people[THEM];
  const heading = t('overview.heading', { name });

  return (
    <Page title={t('overview.heading', { name: isolate(name) })} nav="overview" wide>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <div className="page-head">
          <h1>{heading}</h1>
          <p className="mono muted">
            {stats.range[0].slice(0, 10) === stats.range[1].slice(0, 10)
              ? f.date(stats.range[0])
              : t('overview.range', { from: f.date(stats.range[0]), to: f.date(stats.range[1]) })}
          </p>
        </div>
        {note && <UpdateBanner note={note} />}
        <SampleNote chat={chat} />
        <SafetyCard flags={flags} />
        <div className="cols stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
          <HeadlineTiles stats={stats} />
          <div className="stack">
            <MonthlyChart stats={stats} />
            <HourlyChart stats={stats} />
          </div>
        </div>
        <p className="small muted">{t('overview.footnote')}</p>
        {chat.me !== null && (
          <p className="small muted" data-me>
            {t('overview.me', { name: isolate(chat.me) })}{' '}
            <a className="quiet-link" href={routeHref({ name: 'who', chatId: chat.id })}>
              {t('overview.me.change')}
            </a>
          </p>
        )}
        <ReplyEntry chatId={chat.id} />
        <ReportList chatId={chat.id} />
        {!chat.sample && (
          <Button variant="quiet" block href={routeHref({ name: 'import' })}>
            <Icon name="plus" />
            {t('chats.update')}
          </Button>
        )}
        {chat.sample && (
          <Button variant="primary" block href={routeHref({ name: 'import' })}>
            <Icon name="plus" />
            {t('start.chat')}
          </Button>
        )}
      </div>
    </Page>
  );
}
