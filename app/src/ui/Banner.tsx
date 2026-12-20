import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

interface BannerProps {
  /** 'good': something worked. 'bad': something failed and what to do about it. */
  tone?: 'neutral' | 'good' | 'bad';
  title?: string;
  children?: ReactNode;
  /** A small button on the right. */
  action?: ReactNode;
  icon?: IconName;
}

const DEFAULT_ICON = { neutral: 'info', good: 'check', bad: 'notice' } as const;

/**
 * One line of status inside the page flow. Always a sign and words, never colour alone.
 * Failures interrupt (role="alert"); the rest wait their turn (role="status").
 */
export function Banner({ tone = 'neutral', title, children, action, icon }: BannerProps) {
  return (
    <div
      className={cx('banner', tone === 'good' && 'banner--good', tone === 'bad' && 'banner--bad')}
      role={tone === 'bad' ? 'alert' : 'status'}
    >
      <Icon name={icon ?? DEFAULT_ICON[tone]} />
      <div>
        {title && <strong className="banner__title">{title}</strong>}
        {children}
      </div>
      {action && <div className="banner__action">{action}</div>}
    </div>
  );
}
