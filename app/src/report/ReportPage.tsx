import type { ReactNode } from 'react';
import { THEM } from '../charts/series';
import { useI18n, type Key } from '../i18n';
import { isolate } from '../overview/chatNames';
import { REPORT_PARTS, routeHref, type ReportPart, type Route } from '../router';
import { Page } from '../shell/Page';
import type { ChatRecord, StatsRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Icon } from '../ui/Icon';
import { useStatsRecord } from './useStatsRecord';

export const PART_TITLE: Record<ReportPart, Key> = {
  balance: 'report.balance',
  rhythm: 'report.rhythm',
  warmth: 'report.warmth',
  words: 'report.words',
};

/**
 * The one line on every report screen of a chat with safety flags (PRODUCT.md 8.1): it links
 * back to the safety-first card on the overview and sits above the first chart.
 */
export function SafetyNotice({ chatId }: { chatId: string }) {
  const { t } = useI18n();
  return (
    <a className="notice" href={routeHref({ name: 'overview', chatId })}>
      <Icon name="notice" />
      <span>{t('report.safety')}</span>
      <Icon name="chevron" />
    </a>
  );
}

/** Previous and next screen of the report, by name. After the last one comes the written report. */
export function Pager({ chatId, part }: { chatId: string; part: ReportPart }) {
  const { t } = useI18n();
  const i = REPORT_PARTS.indexOf(part);
  const before = REPORT_PARTS[i - 1];
  const after = REPORT_PARTS[i + 1];
  const next: { route: Route; label: string } = after
    ? { route: { name: 'report', chatId, part: after }, label: t(PART_TITLE[after]) }
    : { route: { name: 'narrative', chatId }, label: t('narr.title') };
  return (
    <nav className="pager" aria-label={t('report.pager')}>
      {before && (
        <a className="btn pager__prev" href={routeHref({ name: 'report', chatId, part: before })}>
          <Icon name="chevron" />
          {t(PART_TITLE[before])}
        </a>
      )}
      <a className="btn pager__next" href={routeHref(next.route)}>
        {next.label}
        <Icon name="chevron" />
      </a>
    </nav>
  );
}

/** A section that has too little to draw keeps its title and says so; it is never missing. */
export function Thin({ id, title }: { id: string; title: string }) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 className="card__title" id={`${id}-title`}>
        {title}
      </h2>
      <p>
        <strong>{t('report.thin.title')}</strong>
      </p>
      <p className="small muted">{t('report.thin.body')}</p>
    </section>
  );
}

interface ReportPageProps {
  chat: ChatRecord;
  part: ReportPart;
  /** The sections of this screen, given the chat's stored numbers. */
  children: (record: StatsRecord) => ReactNode;
}

/**
 * The frame of one report screen: whose chat, the screen's name, the safety line when the
 * chat has flags, the sections, and the way on. The back arrow goes to the overview.
 */
export function ReportPage({ chat, part, children }: ReportPageProps) {
  const { t } = useI18n();
  const loaded = useStatsRecord(chat.id);
  const title = t(PART_TITLE[part]);
  const back: Route = { name: 'overview', chatId: chat.id };

  if (loaded.state === 'loading') {
    return (
      <Page title={title} nav="overview" back={back} wide>
        <p className="visually-hidden" role="status">
          {t('loading')}
        </p>
      </Page>
    );
  }

  if (loaded.state === 'missing') {
    return (
      <Page title={title} nav="overview" back={back}>
        <div className="stack">
          <h1>{title}</h1>
          <Banner tone="bad" title={t('err.read.title')}>
            {t('err.read.body')}
          </Banner>
        </div>
      </Page>
    );
  }

  const { record } = loaded;
  const name = record.stats.people[THEM];
  const flagged = record.flags.some((flag) => flag.count > 0);
  return (
    <Page title={`${title} · ${t('overview.heading', { name: isolate(name) })}`} nav="overview" back={back} wide>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <div className="page-head">
          <p className="mono muted">{t('overview.heading', { name })}</p>
          <h1>{title}</h1>
        </div>
        {flagged && <SafetyNotice chatId={chat.id} />}
        <div className="report">{children(record)}</div>
        <Pager chatId={chat.id} part={part} />
      </div>
    </Page>
  );
}
