import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '../test/app';
import { click } from '../test/render';
import type { PwaEvents } from './register';
import { UpdatePrompt } from './UpdatePrompt';

afterEach(() => {
  vi.useRealTimers();
});

function mount(lang: 'en' | 'ja' = 'en') {
  let events!: PwaEvents;
  const view = renderScreen(<UpdatePrompt register={(e) => (events = e)} />, { lang });
  return { ...view, events: () => events };
}

describe('UpdatePrompt', () => {
  it('shows nothing until there is something to say', () => {
    expect(mount().container.innerHTML).toBe('');
  });

  it('says once, politely, that the app now works offline, then steps aside', () => {
    vi.useFakeTimers();
    const view = mount();
    act(() => view.events().onOfflineReady());
    const banner = view.container.querySelector('.banner')!;
    expect(banner.getAttribute('role')).toBe('status');
    expect(banner.textContent).toBe('RUMU now works offline.');
    act(() => void vi.advanceTimersByTime(6100));
    expect(view.container.innerHTML).toBe('');
  });

  it.each(['#/start', '#/import', '#/chat/one/you', '#/chat/one/narrative/send', '#/reply/send', '#/reply/options', '#/reply/picture'])('never lies over %s: it waits until that page is left', (hash) => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', hash);
    const view = mount();
    act(() => view.events().onOfflineReady());
    act(() => void vi.advanceTimersByTime(20_000));
    expect(view.container.innerHTML).toBe('');
    act(() => {
      window.history.replaceState(null, '', '#/');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(view.container.querySelector('.banner')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(6100));
    expect(view.container.innerHTML).toBe('');
  });

  it('offers a new version as a status banner with a Reload button, not a dialog', () => {
    const view = mount();
    const apply = vi.fn();
    act(() => view.events().onUpdateReady(apply));
    const banner = view.container.querySelector('.banner')!;
    expect(banner.getAttribute('role')).toBe('status');
    expect(banner.textContent).toBe('A new version of RUMU is ready.Reload');
    expect(view.container.querySelector('dialog')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    click(banner.querySelector('button'));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('keeps the update prompt until the user acts', () => {
    vi.useFakeTimers();
    const view = mount('ja');
    act(() => view.events().onUpdateReady(() => undefined));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(view.container.querySelector('.banner')!.textContent).toBe('RUMUの新しいバージョンがあります。再読み込み');
  });
});
