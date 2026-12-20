import { describe, expect, it } from 'vitest';
import { renderScreen } from '../test/app';
import { Page } from './Page';

describe('Page', () => {
  it('has one main landmark, a banner with the wordmark, and sets the document title', () => {
    const { container } = renderScreen(
      <Page title="Settings">
        <h1>Settings</h1>
      </Page>,
    );
    expect(container.querySelectorAll('main')).toHaveLength(1);
    expect(container.querySelector('header.topbar svg[role="img"]')!.getAttribute('aria-label')).toBe('RUMU');
    expect(document.title).toBe('Settings · RUMU');
  });

  it('moves focus to the heading of the new screen', () => {
    const { container } = renderScreen(
      <Page title="Chats">
        <h1>Chats</h1>
      </Page>,
    );
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });

  it('shows the navigation with the current item only when asked', () => {
    const without = renderScreen(
      <Page title="Add a chat">
        <h1>Add a chat</h1>
      </Page>,
    ).container;
    expect(without.querySelector('nav')).toBeNull();
    expect(without.querySelector('.app')!.className).toBe('app');

    const withNav = renderScreen(
      <Page title="Chats" nav="chats">
        <h1>Chats</h1>
      </Page>,
      { lang: 'ja' },
    ).container;
    expect(withNav.querySelector('.app')!.className).toBe('app app--with-nav');
    const links = Array.from(withNav.querySelectorAll('nav a'));
    expect(links.map((a) => a.textContent)).toEqual(['まとめ', 'トーク', '設定']);
    expect(withNav.querySelector('nav [aria-current="page"]')!.textContent).toBe('トーク');
  });

  it('swaps the wordmark for a labelled back link', () => {
    const { container } = renderScreen(
      <Page title="Add a chat" back={{ name: 'chats' }}>
        <h1>Add a chat</h1>
      </Page>,
    );
    const back = container.querySelector('header a')!;
    expect(back.getAttribute('href')).toBe('#/chats');
    expect(back.getAttribute('aria-label')).toBe('Back');
    expect(container.querySelector('header svg[role="img"]')).toBeNull();
  });

  it('widens for the overview', () => {
    const { container } = renderScreen(
      <Page title="Overview" wide>
        <h1>x</h1>
      </Page>,
    );
    expect(container.querySelector('main')!.className).toBe('page page--wide');
  });
});
