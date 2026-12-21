import { pill } from './scale';
import { useMeasuredWidth } from './useMeasuredWidth';

export interface LedgerBar {
  /** The phrase, exactly as the lexicon names it. */
  phrase: string;
  you: number;
  them: number;
}

interface LedgerBarsProps {
  rows: readonly LedgerBar[];
  /** Formats the count written at the end of each stroke. */
  count: (n: number) => string;
  /** The sentence that stands in for the picture (role="img"). */
  alt: string;
  /** Unique id prefix for the <title>. */
  id: string;
}

/** Geometry of one row: the phrase, then one stroke per person with its count after it. */
export const LEDGER = { row: 56, label: 14, you: 22, them: 36, stroke: 8, countRoom: 56 } as const;

/** How long the stroke for `value` is when the longest (`max`) spans `room` pixels. */
export function ledgerLength(value: number, max: number, room: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.max(LEDGER.stroke, (value / max) * room);
}

/**
 * The phrase ledger as paired horizontal strokes: for each phrase, how often you said it and
 * how often they did, on one shared scale so rows can be compared with each other.
 */
export function LedgerBars({ rows, count, alt, id }: LedgerBarsProps) {
  const [svg, width] = useMeasuredWidth<SVGSVGElement>();
  const max = rows.reduce((m, r) => Math.max(m, r.you, r.them), 0);
  const room = Math.max(40, width - LEDGER.countRoom);
  const height = Math.max(rows.length * LEDGER.row, 1);
  const titleId = `${id}-alt`;
  return (
    <svg ref={svg} className="chart chart--ledger" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{alt}</title>
      {rows.map((row, i) => {
        const y = i * LEDGER.row;
        const you = ledgerLength(row.you, max, room);
        const them = ledgerLength(row.them, max, room);
        return (
          <g key={row.phrase} aria-hidden="true" data-phrase={row.phrase}>
            <text className="phrase" x="0" y={y + LEDGER.label}>
              {row.phrase}
            </text>
            {you > 0 && <path className="mark-a" d={pill(0, you, y + LEDGER.you, LEDGER.stroke)} />}
            <text className="axis" x={you + 6} y={y + LEDGER.you + LEDGER.stroke}>
              {count(row.you)}
            </text>
            {them > 0 && <path className="mark-b" d={pill(0, them, y + LEDGER.them, LEDGER.stroke)} />}
            <text className="axis" x={them + 6} y={y + LEDGER.them + LEDGER.stroke}>
              {count(row.them)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
