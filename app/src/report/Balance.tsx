import type { CSSProperties } from 'react';
import { ChartCard, peopleTable } from '../charts/ChartCard';
import { monthTicks, startsSeries, THEM, YOU } from '../charts/series';
import { StackedBars } from '../charts/StackedBars';
import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { shareExtremes, shareSeries, shares, startsByMonth } from './balance';
import { Thin } from '../charts/Thin';
import { tooFewMessages, tooFewMonths } from '../charts/thin';

/** A two-part stroke with what each part is, in words and numbers. */
function Split({ you, them, name }: { you: number; them: number; name: string }) {
  const { t, f } = useI18n();
  return (
    <>
      <div className="stat__split" style={{ '--a': shares(you, them).you } as CSSProperties} aria-hidden="true" />
      <div className="stat__legend">
        <span className="you">
          {t('common.you')} · {f.int(you)}
        </span>
        <span className="them">
          {name} · {f.int(them)}
        </span>
      </div>
    </>
  );
}

/** Who writes more (PRODUCT.md 8.2): text messages only, shares that add up to 100. */
export function ShareSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const name = stats.people[THEM];
  const you = stats.totals.text[YOU] ?? 0;
  const them = stats.totals.text[THEM] ?? 0;
  if (you + them === 0) return <Thin id="share" title={t('share.title')} />;
  const share = shares(you, them);
  return (
    <section className="card" aria-labelledby="share-title" data-section="share" data-raw={`${you}/${them}`}>
      <h2 className="card__title" id="share-title">
        {t('share.title')}
      </h2>
      <p className="small muted">{t('share.explain')}</p>
      <p className="fact">{t('share.fact', { a: f.int(share.you), b: f.int(share.them), name: isolate(name) })}</p>
      <Split you={you} them={them} name={name} />
      <p className="small muted">{t('report.textonly')}</p>
    </section>
  );
}

/** Your share, month by month: one bar per month, cut at half and half. */
export function ShareMonthChart({ stats }: { stats: Stats }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const series = shareSeries(stats);
  const extremes = shareExtremes(series);
  if (!extremes || tooFewMonths(stats) || tooFewMessages(stats)) return <Thin id="chart-share" title={t('share.month.title')} />;
  const name = stats.people[THEM];
  const words = {
    high: f.month(extremes.high.key),
    top: f.int(extremes.high.you),
    low: f.month(extremes.low.key),
    bottom: f.int(extremes.low.you),
  };
  const percent = (n: number) => f.percent(n / 100);
  return (
    <ChartCard
      id="chart-share"
      title={t('share.month.title')}
      explain={t('share.month.explain')}
      themName={name}
      caption={t('share.month.caption', words)}
      table={{
        head: t('chart.col.month'),
        columns: [t('common.you'), name],
        rows: series.map((p) => ({
          key: p.key,
          label: f.month(p.key),
          cells: p.total > 0 ? [percent(p.you), percent(p.them)] : ['–', '–'],
        })),
      }}
    >
      <StackedBars
        id="chart-share"
        series={series}
        ticks={monthTicks(series)}
        tickLabel={f.monthShort}
        axisLabel={percent}
        axisTop={100}
        half
        alt={t('share.month.alt', {
          ...words,
          name: isolate(name),
          from: f.month(series[0]!.key),
          to: f.month(series[series.length - 1]!.key),
        })}
      />
    </ChartCard>
  );
}

/** Who starts (PRODUCT.md 8.3): the first message after more than four hours of silence. */
export function StartsSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const name = stats.people[THEM];
  const you = stats.totals.initiations[YOU] ?? 0;
  const them = stats.totals.initiations[THEM] ?? 0;
  const n = you + them;
  return (
    <section className="card" aria-labelledby="starts-title" data-section="starts" data-raw={`${you}/${them}`}>
      <h2 className="card__title" id="starts-title">
        {t('starts.title')}
      </h2>
      <p className="small muted">{t('starts.explain')}</p>
      {n <= 1 ? (
        <p>{t('starts.none')}</p>
      ) : (
        <>
          <p className="fact">{t('starts.fact', { n: f.int(n), a: f.int(you), b: f.int(them), name: isolate(name) })}</p>
          <Split you={you} them={them} name={name} />
        </>
      )}
    </section>
  );
}

/** Who starts, month by month: side by side, because the question is which bar is taller. */
export function StartsMonthChart({ stats }: { stats: Stats }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const series = startsSeries(stats);
  if (tooFewMonths(stats) || !series.some((p) => p.total > 0)) return <Thin id="chart-starts" title={t('starts.month.title')} />;
  const name = stats.people[THEM];
  const more = startsByMonth(series);
  const words = { n: f.int(more.months), a: f.int(more.you), b: f.int(more.them), name: isolate(name) };
  return (
    <ChartCard
      id="chart-starts"
      title={t('starts.month.title')}
      explain={t('starts.month.explain')}
      themName={name}
      caption={t('starts.month.caption', words)}
      table={peopleTable(series, t('chart.col.month'), f.month, name, i18n)}
    >
      <StackedBars
        id="chart-starts"
        series={series}
        ticks={monthTicks(series)}
        tickLabel={f.monthShort}
        axisLabel={f.compact}
        paired
        alt={t('starts.month.alt', { ...words, from: f.month(series[0]!.key), to: f.month(series[series.length - 1]!.key) })}
      />
    </ChartCard>
  );
}
