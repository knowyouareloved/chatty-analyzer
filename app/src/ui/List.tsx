import type { MouseEventHandler, ReactNode } from 'react';
import { cx } from './cx';

/** A group of rows on one surface, with hairlines between them. */
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="list" aria-label={label}>
      {children}
    </ul>
  );
}

interface ListRowProps {
  title: string;
  meta?: ReactNode;
  /** Leading slot: an icon or initials. */
  lead?: ReactNode;
  /** Trailing slot: a value, a chevron, a button. */
  trail?: ReactNode;
  /** Makes the whole row a link. */
  href?: string;
  /** Makes the whole row a button. */
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** A destructive entry point (settings: delete everything). */
  danger?: boolean;
  /** Marks the row as the current item of its list. */
  current?: boolean;
}

export function ListRow({ title, meta, lead, trail, href, onClick, danger, current }: ListRowProps) {
  const className = cx('row', danger && 'row--danger');
  const inner = (
    <>
      {lead && (
        <span className="row__lead" aria-hidden="true">
          {lead}
        </span>
      )}
      <span className="row__body">
        <span className="row__title">{title}</span>
        {meta && <span className="row__meta">{meta}</span>}
      </span>
      {trail && <span className="row__trail">{trail}</span>}
    </>
  );
  return (
    <li>
      {href !== undefined ? (
        <a className={className} href={href} aria-current={current ? 'true' : undefined}>
          {inner}
        </a>
      ) : onClick ? (
        <button className={className} type="button" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className={className}>{inner}</div>
      )}
    </li>
  );
}
