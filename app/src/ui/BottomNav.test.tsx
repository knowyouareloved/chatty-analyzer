import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { BottomNav } from './BottomNav';

const items = [
  { key: 'overview', href: '#/', label: 'Overview', icon: 'overview' },
  { key: 'chats', href: '#/chats', label: 'Chats', icon: 'chats' },
  { key: 'settings', href: '#/settings', label: 'Settings', icon: 'settings' },
] as const;

describe('BottomNav', () => {
  it('is a named navigation landmark of real links', () => {
    const { container } = render(<BottomNav label="Main" items={items} current="chats" />);
    const nav = container.querySelector('nav.nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Main');
    const links = Array.from(nav.querySelectorAll('a.nav__item'));
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#/', '#/chats', '#/settings']);
    expect(links.map((a) => a.textContent)).toEqual(['Overview', 'Chats', 'Settings']);
  });

  it('marks exactly the current page', () => {
    const { container } = render(<BottomNav label="Main" items={items} current="chats" />);
    const current = container.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]!.textContent).toBe('Chats');
  });

  it('marks nothing when the screen is not one of the tabs', () => {
    const { container } = render(<BottomNav label="Main" items={items} />);
    expect(container.querySelector('[aria-current]')).toBeNull();
  });
});
