import { splitPills } from './scale';
import { useMeasuredWidth } from './useMeasuredWidth';

interface SplitBarProps {
  /** The two parts, in whatever unit: only their proportion is drawn. */
  you: number;
  them: number;
  /** The sentence that stands in for the picture (role="img"). */
  alt: string;
  /** Unique id prefix for the <title>. */
  id: string;
}

const HEIGHT = 14;

/**
 * One stroke in two parts, you then them: who has how much of a whole. Drawn at the measured
 * width; the numbers are in the words and the table around it.
 */
export function SplitBar({ you, them, alt, id }: SplitBarProps) {
  const [svg, width] = useMeasuredWidth<SVGSVGElement>();
  const both = you + them;
  const parts = both > 0 ? splitPills(you / both, width, 0, HEIGHT) : { a: null, b: null };
  const titleId = `${id}-alt`;
  return (
    <svg
      ref={svg}
      className="chart chart--split"
      viewBox={`0 0 ${width} ${HEIGHT}`}
      height={HEIGHT}
      role="img"
      aria-labelledby={titleId}
    >
      <title id={titleId}>{alt}</title>
      <g aria-hidden="true">
        {parts.a && <path className="mark-a" d={parts.a} />}
        {parts.b && <path className="mark-b" d={parts.b} />}
      </g>
    </svg>
  );
}
