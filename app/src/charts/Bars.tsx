import { barSlot, frameFor, niceAxis, roundTopBar, yFor } from './scale';
import { useMeasuredWidth } from './useMeasuredWidth';

interface BarsProps {
  bars: readonly { key: string; value: number }[];
  /** The label under each bar. */
  tickLabel: (key: string) => string;
  /** Formats the three axis numbers (0, middle, top). */
  axisLabel: (value: number) => string;
  /** The key of the bar to draw in the accent colour (the highest). */
  peak?: string;
  /** The sentence that stands in for the picture (role="img"). */
  alt: string;
  /** Unique id prefix for the <title>. */
  id: string;
}

/**
 * A bar chart of one series (both people together), every bar labelled: days of the week.
 * Same frame, gridlines and pen-stroke tops as the stacked chart.
 */
export function Bars({ bars, tickLabel, axisLabel, peak, alt, id }: BarsProps) {
  const [svg, width] = useMeasuredWidth<SVGSVGElement>();
  const frame = frameFor(width);
  const max = bars.reduce((m, b) => Math.max(m, b.value), 0);
  const { top, mid } = niceAxis(max);
  const titleId = `${id}-alt`;
  return (
    <svg ref={svg} className="chart" viewBox={`0 0 ${frame.width} ${frame.height}`} height={frame.height} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{alt}</title>
      {[0, mid, top].map((value) => {
        const y = yFor(value, top, frame);
        return (
          <g key={value} aria-hidden="true">
            <line className="grid" x1={frame.left} x2={frame.right} y1={y} y2={y} />
            <text className="axis" x={frame.left - 6} y={y + 4} textAnchor="end">
              {axisLabel(value)}
            </text>
          </g>
        );
      })}
      {bars.map((bar, i) => {
        const slot = barSlot(i, bars.length, frame);
        return (
          <g key={bar.key} aria-hidden="true" data-key={bar.key}>
            {bar.value > 0 && (
              <path
                className={bar.key === peak ? 'mark mark--peak' : 'mark'}
                d={roundTopBar(slot.x, slot.width, frame.bottom, yFor(bar.value, top, frame))}
              />
            )}
            <text className="axis" x={slot.x + slot.width / 2} y={frame.labelY} textAnchor="middle">
              {tickLabel(bar.key)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
