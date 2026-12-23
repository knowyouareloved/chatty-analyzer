import { act, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider, useI18n } from '../i18n';
import type { Language } from '../storage';
import { renderScreen } from '../test/app';
import { click } from '../test/render';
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

  it('moves focus again when a loading screen turns into the real one', () => {
    function Late() {
      const [ready, setReady] = useState(false);
      return ready ? (
        <Page title="Overview" about="Maya">
          <h1>You and Maya</h1>
        </Page>
      ) : (
        <Page title="Overview">
          <button onClick={() => setReady(true)}>load</button>
        </Page>
      );
    }
    const view = renderScreen(<Late />);
    click(view.container.querySelector('main button'));
    expect(document.activeElement).toBe(view.container.querySelector('h1'));
    expect(document.title).toBe('Overview · RUMU');
  });

  it('leaves the focus where it is when only the language changes', () => {
    function Choosing() {
      const { t } = useI18n();
      return (
        <Page title={t('settings.title')}>
          <h1>{t('settings.title')}</h1>
          <button>next</button>
        </Page>
      );
    }
    const show = (lang: Language) => (
      <I18nProvider lang={lang}>
        <Choosing />
      </I18nProvider>
    );
    function Switch() {
      const [lang, setLang] = useState<Language>('en');
      return (
        <div onKeyDown={() => setLang('es')}>{show(lang)}</div>
      );
    }
    const { container } = renderScreen(<Switch />);
    const button = container.querySelector<HTMLButtonElement>('main button')!;
    act(() => button.focus());
    act(() => void button.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' })));
    expect(container.querySelector('h1')!.textContent).toBe('Ajustes');
    expect(document.activeElement).toBe(button);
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
    expect(links.map((a) => a.textContent)).toEqual(['まとめ', '返信', 'トーク', '設定']);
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
