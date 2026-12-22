import { barSlot, frameFor, niceAxis, stackedBar, yFor } from './scale';
import type { Point } from './series';
import { useMeasuredWidth } from './useMeasuredWidth';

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
  /** A fixed top for the axis instead of a round number above the data (100 for shares). */
  axisTop?: number;
  /** Cut a line through every bar at half the axis: "half and half" on a chart of shares. */
  half?: boolean;
}

/**
 * A stacked bar chart drawn by hand as SVG: "you" at the bottom, "them" on top, three
 * hairline gridlines, round pen tops. To assistive tech it is one image with a sentence;
 * the numbers themselves are in the data table next to it.
 */
export function StackedBars({ series, ticks, tickLabel, axisLabel, alt, id, axisTop, half }: StackedBarsProps) {
  const max = series.reduce((m, p) => Math.max(m, p.total), 0);
  const { top, mid } = axisTop ? { top: axisTop, mid: axisTop / 2 } : niceAxis(max);
  const n = series.length;
  const titleId = `${id}-alt`;

  const [svg, width] = useMeasuredWidth<SVGSVGElement>();
  const FRAME = frameFor(width);

  return (
    <svg
      ref={svg}
      className="chart"
      viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
      height={FRAME.height}
      role="img"
      aria-labelledby={titleId}
    >
      <title id={titleId}>{alt}</title>
      {[0, mid, top].map((value) => {
        const y = yFor(value, top, FRAME);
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
        const bar = stackedBar(i, n, p.you, p.them, top, FRAME);
        const slot = barSlot(i, n, FRAME);
        return (
          <g key={p.key} aria-hidden="true" data-key={p.key}>
            {bar.you && <path className="mark-a" d={bar.you} />}
            {bar.them && <path className="mark-b" d={bar.them} />}
            {half && p.total > 0 && (
              <line className="half" x1={slot.x} x2={slot.x + slot.width} y1={yFor(mid, top, FRAME)} y2={yFor(mid, top, FRAME)} />
            )}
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
