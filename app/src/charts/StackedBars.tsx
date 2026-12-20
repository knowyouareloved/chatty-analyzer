import { useEffect, useRef, useState } from 'react';
import { barSlot, frameFor, niceAxis, stackedBar, yFor } from './scale';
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

  // Draw at the measured width (DESIGN: "draw at the measured width instead of scaling the
  // SVG"). Until measured, and where ResizeObserver is missing, the mockup's 320 is used.
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setWidth(Math.round(w));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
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
