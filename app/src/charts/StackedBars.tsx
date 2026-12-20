import { FRAME, niceAxis, stackedBar, barSlot, yFor } from './scale';
import type { Point } from './series';

interface StackedBarsProps {
  series: readonly Point[];
  /** Keys of the points that get a label under the axis. */
  ticks: ReadonlySet<string>;
  tickLabel: (key: string) => string;
  /** Formats the three axis numbers (0, middle, top). */
  axisLabel: (value: number) => string;
  /** The sentence that stands in for the picture (role="img"). */
  alt: string;
  /** Unique id prefix for the <title>. */
  id: string;
}

/**
 * A stacked bar chart drawn by hand as SVG: "you" at the bottom, "them" on top, three
 * hairline gridlines, round pen tops. To assistive tech it is one image with a sentence;
 * the numbers themselves are in the data table next to it.
 */
export function StackedBars({ series, ticks, tickLabel, axisLabel, alt, id }: StackedBarsProps) {
  const max = series.reduce((m, p) => Math.max(m, p.total), 0);
  const { top, mid } = niceAxis(max);
  const n = series.length;
  const titleId = `${id}-alt`;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
      role="img"
      aria-labelledby={titleId}
      preserveAspectRatio="xMidYMid meet"
    >
      <title id={titleId}>{alt}</title>
      {[0, mid, top].map((value) => {
        const y = yFor(value, top);
        return (
          <g key={value} aria-hidden="true">
            <line className="grid" x1={FRAME.left} x2={FRAME.right} y1={y} y2={y} />
            <text className="axis" x={FRAME.left - 6} y={y + 4} textAnchor="end">
              {axisLabel(value)}
            </text>
          </g>
        );
      })}
      {series.map((p, i) => {
        const bar = stackedBar(i, n, p.you, p.them, top);
        const slot = barSlot(i, n);
        return (
          <g key={p.key} aria-hidden="true" data-key={p.key}>
            {bar.you && <path className="mark-a" d={bar.you} />}
            {bar.them && <path className="mark-b" d={bar.them} />}
            {ticks.has(p.key) && (
              <text className="axis" x={slot.x + slot.width / 2} y={FRAME.labelY} textAnchor="middle">
                {tickLabel(p.key)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
