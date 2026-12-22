import { Bars } from '../charts/Bars';
import { ChartCard, peopleTable } from '../charts/ChartCard';
import { HourlyChart } from '../charts/HourlyChart';
import { MonthlyChart } from '../charts/MonthlyChart';
import { hourlySeries, monthlySeries, peak, THEM, YOU } from '../charts/series';
import { StackedBars } from '../charts/StackedBars';
import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { Thin } from './ReportPage';
import { highest, longestSilence, silences, spanDays, weekdayPeople, weekdaySeries } from './rhythm';

/** Fewer messages than this and a chart of hours or weekdays says more than the chat does. */
export const THIN_MESSAGES = 20;

const ALL_DAYS: ReadonlySet<string> = new Set(['1', '2', '3', '4', '5', '6', '7']);

/** Time of day: the overview's chart again, with the note that it counts text messages. */
export function HourSection({ stats }: { stats: Stats }) {
  const { t } = useI18n();
  const total = hourlySeries(stats).reduce((sum, p) => sum + p.total, 0);
  if (total < THIN_MESSAGES) return <Thin id="chart-hour" title={t('chart.hour.title')} />;
  return <HourlyChart stats={stats} textOnly />;
}

/** Day of the week, Monday first. Split by person when the stats carry that. */
export function WeekSection({ stats }: { stats: Stats }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const name = stats.people[THEM];
  const people = weekdayPeople(stats);
  const bars = people ? people.map((p) => ({ key: p.key, value: p.total })) : weekdaySeries(stats);
  const best = highest(bars);
  const total = bars.reduce((sum, b) => sum + b.value, 0);
  if (!best || total < THIN_MESSAGES) return <Thin id="chart-week" title={t('rhythm.week.title')} />;
  const day = (key: string) => f.weekday(Number(key));
  const short = (key: string) => f.weekdayShort(Number(key));
  const alt = t('rhythm.week.alt', { name: isolate(name), day: day(best.key), n: f.int(best.value) });
  return (
    <ChartCard
      id="chart-week"
      title={t('rhythm.week.title')}
      // The core's per-person weekdays count text messages (as the hour chart does), so the
      // line "every message in the chat" is only true of the older, undivided count.
      explain={people ? undefined : t('rhythm.week.explain')}
      themName={people ? name : undefined}
      notes={people ? [t('report.textonly')] : undefined}
      caption={t('rhythm.week.caption', { day: day(best.key), n: f.int(best.value) })}
      table={
        people
          ? peopleTable(people, t('chart.col.day'), day, name, i18n)
          : { head: t('chart.col.day'), columns: [t('chart.col.total')], rows: bars.map((b) => ({ key: b.key, label: day(b.key), cells: [f.int(b.value)] })) }
      }
    >
      {people ? (
        <StackedBars id="chart-week" series={people} ticks={ALL_DAYS} tickLabel={short} axisLabel={f.compact} alt={alt} />
      ) : (
        <Bars id="chart-week" bars={bars} peak={best.key} tickLabel={short} axisLabel={f.compact} alt={alt} />
      )}
    </ChartCard>
  );
}

/** Messages per month, with the note that it counts text messages. */
export function MonthSection({ stats }: { stats: Stats }) {
  const { t } = useI18n();
  const series = monthlySeries(stats);
  if (!peak(series) || series.filter((p) => p.total > 0).length < 2) return <Thin id="chart-month" title={t('chart.month.title')} />;
  return <MonthlyChart stats={stats} textOnly />;
}

/**
 * Streaks and silences (PRODUCT.md 8.5): each number with a line saying what it counts. A
 * silence is described, never interpreted.
 */
export function QuietSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const name = stats.people[THEM];
  const days = (n: number) => t(n === 1 ? 'unit.days.one' : 'unit.days');
  const silence = longestSilence(stats);
  const streak = stats.totals.longest_streak_days;
  const active = stats.totals.days_active;
  const [recordDay, recordCount] = stats.totals.record_day;
  const listed = silences(stats);
  return (
    <section className="card" aria-labelledby="quiet-title" data-section="quiet">
      <h2 className="card__title" id="quiet-title">
        {t('quiet.title')}
      </h2>
      <dl className="figures">
        <div data-figure="streak" data-raw={streak}>
          <dt>{t('stat.streak')}</dt>
          <dd>
            {f.int(streak)}
            <span className="stat__unit">{days(streak)}</span>
          </dd>
          <dd className="small muted">{t('streak.explain')}</dd>
        </div>
        <div data-figure="silence" data-raw={silence?.days ?? 0}>
          <dt>{t('stat.silence')}</dt>
          <dd>
            {f.int(silence?.days ?? 0)}
            <span className="stat__unit">{days(silence?.days ?? 0)}</span>
          </dd>
          <dd className="small muted">
            {silence
              ? `${t('silence.explain')} ${t('silence.fact', { from: f.date(silence.from), to: f.date(silence.to) })}`
              : t('silence.none')}
          </dd>
        </div>
        <div data-figure="days" data-raw={active}>
          <dt>{t('stat.days')}</dt>
          <dd>
            {f.int(active)}
            <span className="stat__unit">{days(active)}</span>
          </dd>
          <dd className="small muted">{t('active.explain', { n: f.int(spanDays(stats)) })}</dd>
        </div>
        {recordCount > 0 && (
          <div data-figure="record" data-raw={`${recordDay}:${recordCount}`}>
            <dt>{t('stat.record', { date: f.date(recordDay) })}</dt>
            <dd>{f.int(recordCount)}</dd>
          </div>
        )}
        <div data-figure="late" data-raw={stats.totals.late_night_share}>
          <dt>{t('stat.late')}</dt>
          <dd>{f.percent(stats.totals.late_night_share)}</dd>
        </div>
      </dl>
      {listed.length > 0 && (
        <details className="chart-table">
          <summary>{t('silence.list.title')}</summary>
          <div className="chart-table__scroll">
            <table>
              <caption className="visually-hidden">{t('silence.list.title')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('chart.col.from')}</th>
                  <th scope="col">{t('chart.col.to')}</th>
                  <th scope="col">{t('chart.col.days')}</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((s) => (
                  <tr key={`${s.from}/${s.to}`}>
                    <th scope="row">{f.date(s.from)}</th>
                    <td>
                      {f.date(s.to)}
                      <br />
                      <span className="small muted">{s.first === YOU ? t('silence.you') : t('silence.them', { name })}</span>
                    </td>
                    <td>{f.int(s.days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
