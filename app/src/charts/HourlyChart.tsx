import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { isolate } from '../overview/chatNames';
import { ChartCard, peopleTable } from './ChartCard';
import { HOUR_TICKS, hourlySeries, peak, THEM } from './series';
import { StackedBars } from './StackedBars';
import { Thin } from './Thin';
import { tooFewMessages } from './thin';

/** The rhythm of the day: messages by hour, you and them; for a handful of messages, the sentence that it is too few. */
export function HourlyChart({ stats, textOnly }: { stats: Stats; /** Add the line saying that only text messages are counted (report screens). */ textOnly?: boolean }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const series = hourlySeries(stats);
  const best = peak(series);
  if (!best || tooFewMessages(stats)) return <Thin id="chart-hour" title={t('chart.hour.title')} />;
  const name = stats.people[THEM];
  const hour = (key: string) => f.hour(Number(key));
  return (
    <ChartCard
      id="chart-hour"
      title={t('chart.hour.title')}
      themName={name}
      caption={t('chart.hour.caption', { hour: hour(best.key) })}
      notes={textOnly ? [t('report.textonly')] : undefined}
      table={peopleTable(series, t('chart.col.hour'), hour, name, i18n)}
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
