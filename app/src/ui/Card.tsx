import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

interface CardProps {
  /** 'sunk' is a quieter well; 'warn' is reserved for the safety-first card. */
  variant?: 'plain' | 'sunk' | 'warn';
  /** The small label above the title, with an optional icon. */
  label?: string;
  icon?: IconName;
  title?: string;
  /** Heading level of the title, so the page outline stays correct wherever the card sits. */
  level?: 2 | 3 | 4;
  actions?: ReactNode;
  /** Render as a <section> named by its title (a landmark for screen readers). */
  region?: boolean;
  id?: string;
  children?: ReactNode;
}

export function Card({ variant = 'plain', label, icon, title, level = 2, actions, region, id, children }: CardProps) {
  const Heading = `h${level}` as 'h2' | 'h3' | 'h4';
  const titleId = id ? `${id}-title` : undefined;
  const Tag = region ? 'section' : 'div';
  return (
    <Tag
      id={id}
      className={cx('card', variant === 'sunk' && 'card--sunk', variant === 'warn' && 'card--warn')}
      aria-labelledby={region && title ? titleId : undefined}
    >
      {label && (
        <p className="card__label label">
          {icon && <Icon name={icon} />}
          {label}
        </p>
      )}
      {title && (
        <Heading className="card__title" id={titleId}>
          {title}
        </Heading>
      )}
      {children}
      {actions && <div className="card__actions">{actions}</div>}
    </Tag>
  );
}
