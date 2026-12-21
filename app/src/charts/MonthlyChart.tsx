import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { ChartCard, peopleTable } from './ChartCard';
import { monthlySeries, monthTicks, peak, THEM } from './series';
import { StackedBars } from './StackedBars';

/** Messages per month, you and them. */
export function MonthlyChart({ stats }: { stats: Stats }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const series = monthlySeries(stats);
  const best = peak(series);
  if (!best) return null;
  const name = stats.people[THEM];
  const first = series[0]!.key;
  const last = series[series.length - 1]!.key;
  return (
    <ChartCard
      id="chart-month"
      title={t('chart.month.title')}
      themName={name}
      caption={
        best.total === 1
          ? t('chart.month.caption.one', { month: f.month(best.key) })
          : t('chart.month.caption', { month: f.month(best.key), n: f.int(best.total) })
      }
      table={peopleTable(series, t('chart.col.month'), f.month, name, i18n)}
    >
      <StackedBars
        id="chart-month"
        series={series}
        ticks={monthTicks(series)}
        tickLabel={f.monthShort}
        axisLabel={f.compact}
        alt={t('chart.month.alt', {
          from: f.month(first),
          to: f.month(last),
          name: isolate(name),
          month: f.month(best.key),
          n: f.int(best.total),
        })}
      />
    </ChartCard>
  );
}
