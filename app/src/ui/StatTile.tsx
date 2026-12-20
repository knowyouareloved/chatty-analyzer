import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';

export interface StatSplit {
  /** Share that belongs to "you", 0 to 100. */
  you: number;
  /** Legend text under the stroke, already formatted ("You 41%"). */
  youLabel: string;
  themLabel: string;
}

interface StatTileProps {
  /** The number, already formatted for the locale. */
  value: string;
  /** A small unit after the number ("min", "days"). */
  unit?: string;
  /** What it counts, in plain words. */
  label: string;
  /** Spans both columns: the headline number. */
  wide?: boolean;
  split?: StatSplit;
  /** One plain sentence under the label. */
  children?: ReactNode;
}

/**
 * One number with its label. The label comes first in the DOM so a screen reader hears
 * "Messages, 11,739" while the number stays visually on top (CSS order).
 */
export function StatTile({ value, unit, label, wide, split, children }: StatTileProps) {
  const a = split ? Math.min(100, Math.max(0, split.you)) : 0;
  return (
    <div className={cx('stat', wide && 'stat--wide')}>
      <dt className="stat__label">{label}</dt>
      <dd className="stat__value">
        {value}
        {unit && <span className="stat__unit">{unit}</span>}
      </dd>
      {split && (
        <dd className="stat__more">
          <div className="stat__split" style={{ '--a': a } as CSSProperties} aria-hidden="true" />
          <div className="stat__legend">
            <span className="you">{split.youLabel}</span>
            <span className="them">{split.themLabel}</span>
          </div>
        </dd>
      )}
      {children && <dd className="stat__note small muted">{children}</dd>}
    </div>
  );
}

/** The grid of tiles: a description list, so each number is tied to its label. */
export function Stats({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <dl className="stats" aria-label={label}>
      {children}
    </dl>
  );
}
