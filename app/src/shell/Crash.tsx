import { Component, type ReactNode } from 'react';
import { makeI18n } from '../i18n';
import type { Language } from '../storage';
import { Wordmark } from './Wordmark';

interface CrashProps {
  lang: Language;
  /** Changing this (the address) gives a broken screen another chance: going elsewhere works. */
  resetKey: string;
  children: ReactNode;
}

/**
 * The last line of defence (PRODUCT.md 8.15): if a screen throws while rendering, say so in
 * plain words instead of leaving a blank page, and say what matters most: the chats are still
 * on the device. Nothing is reported anywhere; there is nowhere to report to.
 */
export class Crash extends Component<CrashProps, { broken: boolean; at: string }> {
  override state = { broken: false, at: '' };

  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }

  static getDerivedStateFromProps(props: CrashProps, state: { broken: boolean; at: string }) {
    // A new address after a crash: try again with the new screen.
    if (state.at !== props.resetKey) return { broken: state.at === '' ? state.broken : false, at: props.resetKey };
    return null;
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    const { t } = makeI18n(this.props.lang);
    return (
      <div className="app">
        <header className="topbar">
          <Wordmark />
        </header>
        <main className="page">
          <div className="empty" role="alert">
            <h1 className="card__title">{t('crash.title')}</h1>
            <p className="muted">{t('crash.body')}</p>
            <button className="btn btn--primary" type="button" onClick={() => window.location.reload()}>
              {t('crash.reload')}
            </button>
          </div>
        </main>
      </div>
    );
  }
}
