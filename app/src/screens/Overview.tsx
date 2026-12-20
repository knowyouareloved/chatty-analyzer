import { useEffect, useState } from 'react';
import { HourlyChart } from '../charts/HourlyChart';
import { MonthlyChart } from '../charts/MonthlyChart';
import { THEM } from '../charts/series';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { HeadlineTiles } from '../overview/HeadlineTiles';
import { SafetyCard } from '../overview/SafetyCard';
import { routeHref } from '../router';
import { useServices } from '../services';
import { Page } from '../shell/Page';
import type { ChatRecord, StatsRecord } from '../storage';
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

type Loaded = { state: 'loading' } | { state: 'ready'; record: StatsRecord } | { state: 'missing' };

/**
 * The honest read (PRODUCT.md 6.5). The order is fixed: safety card (if any flags), headline
 * numbers, messages per month, time of day, footnote.
 */
export function Overview({ chat }: { chat: ChatRecord }) {
  const { t, f } = useI18n();
  const { storage } = useServices();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    let alive = true;
    setLoaded({ state: 'loading' });
    storage
      .getStats(chat.id)
      .then((record) => {
        if (alive) setLoaded(record ? { state: 'ready', record } : { state: 'missing' });
      })
      .catch(() => {
        if (alive) setLoaded({ state: 'missing' });
      });
    return () => {
      alive = false;
    };
  }, [storage, chat.id]);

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
        <SafetyCard flags={flags} />
        <div className="cols stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
          <HeadlineTiles stats={stats} />
          <div className="stack">
            <MonthlyChart stats={stats} />
            <HourlyChart stats={stats} />
          </div>
        </div>
        <p className="small muted">{t('overview.footnote')}</p>
      </div>
    </Page>
  );
}
