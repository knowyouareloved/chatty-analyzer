import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';

/** The two halves of a you/them legend, already formatted ("You 41%", "Maya 59%"). */
export interface StatLegend {
  you: string;
  them: string;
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
  /** Draws the two-part stroke: the share that belongs to "you", 0 to 100. */
  split?: number;
  /** Says in words what the stroke (or a "you / them" pair of numbers) shows. */
  legend?: StatLegend;
  /** One plain sentence under the label. */
  children?: ReactNode;
  /** A stable name and the unformatted number, as data attributes: lets the browser smoke
   *  test compare what is shown with what the core computed, in any language. */
  name?: string;
  raw?: number | string | null;
}

/**
 * How wide a number with its unit is, in em of the number and in a wide bold font (DejaVu Sans,
 * the widest a computer without our fonts falls back to). The tile makes both smaller together
 * when it is narrower than this, so they never break apart.
 */
export function widthInEm(value: string, unit = ''): number {
  const em = (text: string) =>
    Array.from(text).reduce((sum, c) => sum + (/[.,:\s]/u.test(c) ? 0.4 : /[%m\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(c) ? 1.05 : 0.72), 0);
  // (The unit is set at 0.572 of the number's size, 0.15 of its own size away.)
  return Math.round((em(value) + (unit === '' ? 0 : 0.572 * (em(unit) + 0.15))) * 100) / 100;
}

/** A big number with its unit, on one line whatever the font and the room. */
export function Figure({ value, unit }: { value: string; unit?: string }) {
  return (
    <span className="fit" style={{ '--em': widthInEm(value, unit) } as CSSProperties}>
      {value}
      {unit && <span className="stat__unit">{unit}</span>}
    </span>
  );
}

/**
 * One number with its label. The label comes first in the DOM so a screen reader hears
 * "Messages, 11,739" while the number stays visually on top (CSS order).
 */
export function StatTile({ value, unit, label, wide, split, legend, children, name, raw }: StatTileProps) {
  const a = split === undefined ? 0 : Math.min(100, Math.max(0, split));
  return (
    <div className={cx('stat', wide && 'stat--wide')} data-stat={name} data-raw={raw === undefined ? undefined : String(raw)}>
      <dt className="stat__label">{label}</dt>
      <dd className="stat__value">
        <Figure value={value} unit={unit} />
      </dd>
      {(split !== undefined || legend) && (
        <dd className="stat__more">
          {split !== undefined && (
            <div className="stat__split" style={{ '--a': a } as CSSProperties} aria-hidden="true" />
          )}
          {legend && (
            <div className="stat__legend">
              <span className="you">{legend.you}</span>
              <span className="them">{legend.them}</span>
            </div>
          )}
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
