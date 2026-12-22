import { frameFor, linePath, looseAxis, xCentre, yFor } from './scale';
import type { Point } from './series';
import { useMeasuredWidth } from './useMeasuredWidth';

interface LinesProps {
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

/** With this many points or fewer, each one also gets a dot: a line of one point is nothing. */
const DOTS_UP_TO = 18;

/**
 * Two lines over time, you and them, for numbers that are compared rather than added
 * (affection phrases per month, average message length). Same frame as the bar charts.
 */
export function Lines({ series, ticks, tickLabel, axisLabel, alt, id }: LinesProps) {
  const [svg, width] = useMeasuredWidth<SVGSVGElement>();
  const frame = frameFor(width);
  const max = series.reduce((m, p) => Math.max(m, p.you, p.them), 0);
  const { top, mid } = looseAxis(max);
  const n = series.length;
  const titleId = `${id}-alt`;
  const dots = n <= DOTS_UP_TO;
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
      <g aria-hidden="true">
        {/* Them first, so "you" is drawn on top where the two cross. */}
        <path className="line-b" d={linePath(series.map((p) => p.them), top, frame)} />
        <path className="line-a" d={linePath(series.map((p) => p.you), top, frame)} />
        {dots &&
          series.map((p, i) => (
            <g key={p.key} data-key={p.key}>
              <circle className="dot-b" cx={xCentre(i, n, frame)} cy={yFor(p.them, top, frame)} r="3" />
              <circle className="dot-a" cx={xCentre(i, n, frame)} cy={yFor(p.you, top, frame)} r="3" />
            </g>
          ))}
        {series.map(
          (p, i) =>
            ticks.has(p.key) && (
              <text key={p.key} className="axis" x={xCentre(i, n, frame)} y={frame.labelY} textAnchor="middle">
                {tickLabel(p.key)}
              </text>
            ),
        )}
      </g>
    </svg>
  );
}
