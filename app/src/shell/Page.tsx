import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { SharedLine } from '../native/shared';
import { routeHref, type Route } from '../router';
import { BottomNav, type NavItem } from '../ui/BottomNav';
import { cx } from '../ui/cx';
import { Icon } from '../ui/Icon';
import { Wordmark } from './Wordmark';

export type NavKey = 'overview' | 'reply' | 'chats' | 'settings';

interface PageProps {
  /** Becomes the document title ("Settings · RUMU") so tabs and screen readers name the screen.
   *  Never a name or a word from a chat: browsers write titles into their history, some send that
   *  history to an account, and "Delete everything" cannot reach either. */
  title: string;
  /** Whose chat this screen shows, once that is known. Goes into no title. */
  about?: string;
  /** Shows the bottom navigation with this item current. Steps of the import flow have none. */
  nav?: NavKey;
  /** A back arrow in the top bar instead of the wordmark, leading here. */
  back?: Route;
  /** The overview widens to two columns on a desktop. */
  wide?: boolean;
  children: ReactNode;
}

/**
 * The frame every screen sits in: top bar, one <main>, and the navigation where it applies.
 * On arriving at a screen, focus moves to its <h1> so keyboard and screen-reader users start
 * at the top of the new content instead of where the old screen left them.
 */
export function Page({ title, about, nav, back, wide, children }: PageProps) {
  const { t, lang } = useI18n();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = `${title} · RUMU`;
  }, [title]);

  const spoken = useRef(lang);
  useEffect(() => {
    // The same screen in another language: whoever is choosing one keeps their place.
    if (spoken.current !== lang) {
      spoken.current = lang;
      return;
    }
    const heading = main.current?.querySelector<HTMLElement>('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    // Keyed on what the screen shows: one that first shows a loading state gets its heading a
    // moment later, and focus has to land there too.
  }, [title, about, lang]);

  const items: NavItem[] = [
    { key: 'overview', href: routeHref({ name: 'home' }), label: t('nav.overview'), icon: 'overview' },
    { key: 'reply', href: routeHref({ name: 'reply', step: 'write' }), label: t('nav.reply'), icon: 'reply' },
    { key: 'chats', href: routeHref({ name: 'chats' }), label: t('nav.chats'), icon: 'chats' },
    { key: 'settings', href: routeHref({ name: 'settings' }), label: t('nav.settings'), icon: 'settings' },
  ];

  return (
    <div className={cx('app', nav && 'app--with-nav')}>
      <header className="topbar">
        {back ? (
          <a className="icon-btn icon-btn--back" href={routeHref(back)} aria-label={t('common.back')}>
            <Icon name="chevron" />
          </a>
        ) : (
          <Wordmark />
        )}
      </header>
      <SharedLine />
      <main className={cx('page', wide && 'page--wide')} ref={main}>
        {children}
      </main>
      {nav && <BottomNav label={t('nav.label')} items={items} current={nav} />}
    </div>
  );
}
