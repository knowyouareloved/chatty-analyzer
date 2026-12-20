import { Icon, type IconName } from './Icon';

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: IconName;
}

interface BottomNavProps {
  /** Names the landmark ("Main"). */
  label: string;
  items: readonly NavItem[];
  /** Key of the item for the current screen, if any. */
  current?: string;
}

/** The main navigation: a bar at the bottom on a phone, a rail on the left from 60rem. */
export function BottomNav({ label, items, current }: BottomNavProps) {
  return (
    <nav className="nav" aria-label={label}>
      {items.map((item) => (
        <a
          key={item.key}
          className="nav__item"
          href={item.href}
          aria-current={item.key === current ? 'page' : undefined}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
