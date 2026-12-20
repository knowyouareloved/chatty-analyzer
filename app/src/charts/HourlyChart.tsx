import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { ChartCard } from './ChartCard';
import { HOUR_TICKS, hourlySeries, peak, THEM } from './series';
import { StackedBars } from './StackedBars';

/** The rhythm of the day: messages by hour, you and them. */
export function HourlyChart({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const series = hourlySeries(stats);
  const best = peak(series);
  if (!best) return null;
  const name = stats.people[THEM];
  const hour = (key: string) => f.hour(Number(key));
  return (
    <ChartCard
      id="chart-hour"
      title={t('chart.hour.title')}
      themName={name}
      caption={t('chart.hour.caption', { hour: hour(best.key) })}
      table={{ head: t('chart.col.hour'), rows: series, rowLabel: hour }}
    >
      <StackedBars
        id="chart-hour"
        series={series}
        ticks={HOUR_TICKS}
        tickLabel={(key) => f.hourTick(Number(key))}
        axisLabel={f.compact}
        alt={t('chart.hour.alt', { name: isolate(name), hour: hour(best.key) })}
      />
    </ChartCard>
  );
}
