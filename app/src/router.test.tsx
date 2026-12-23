import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { navigate, parseRoute, routeHref, useRoute, type Route } from './router';
import { render } from './test/render';

describe('parseRoute', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/welcome', { name: 'welcome' }],
    ['#/import', { name: 'import' }],
    ['#/import/', { name: 'import' }],
    ['#/chats', { name: 'chats' }],
    ['#/settings', { name: 'settings' }],
    ['#/chat/abc-123', { name: 'overview', chatId: 'abc-123' }],
    ['#/chat/abc-123/you', { name: 'who', chatId: 'abc-123' }],
    ['#/chat/abc-123/balance', { name: 'report', chatId: 'abc-123', part: 'balance' }],
    ['#/chat/abc-123/rhythm', { name: 'report', chatId: 'abc-123', part: 'rhythm' }],
    ['#/chat/abc-123/warmth', { name: 'report', chatId: 'abc-123', part: 'warmth' }],
    ['#/chat/abc-123/words', { name: 'report', chatId: 'abc-123', part: 'words' }],
    ['#/chat/abc-123/narrative', { name: 'narrative', chatId: 'abc-123' }],
    ['#/chat/abc-123/narrative/send', { name: 'consent', chatId: 'abc-123' }],
    ['#/chat/abc-123/narrative/else', { name: 'not-found' }],
    ['#/chat/abc-123/balance/extra', { name: 'not-found' }],
    ['#/chat', { name: 'not-found' }],
    ['#/chat/abc/else', { name: 'not-found' }],
    ['#/reply', { name: 'reply', step: 'write' }],
    ['#/reply/send', { name: 'reply', step: 'send' }],
    ['#/reply/options', { name: 'reply', step: 'options' }],
    ['#/reply/picture', { name: 'reply', step: 'picture' }],
    ['#/reply/write', { name: 'not-found' }],
    ['#/reply/send/x', { name: 'not-found' }],
    ['#/chat/abc-123/reply', { name: 'reply-from', chatId: 'abc-123' }],
    ['#/start', { name: 'start' }],
    ['#/guide/line', { name: 'guide', app: 'line' }],
    ['#/guide/icq', { name: 'not-found' }],
    ['#/guide', { name: 'not-found' }],
    ['#/history', { name: 'history' }],
    ['#/history/r-1', { name: 'history-item', id: 'r-1' }],
    ['#/nope', { name: 'not-found' }],
    ['#/settings/extra', { name: 'not-found' }],
  ])('%s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('decodes ids and survives a malformed escape', () => {
    expect(parseRoute('#/chat/a%20b')).toEqual({ name: 'overview', chatId: 'a b' });
    expect(parseRoute('#/chat/%E0%A4%A')).toEqual({ name: 'overview', chatId: '%E0%A4%A' });
  });
});

describe('routeHref', () => {
  it('round-trips every real route', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'welcome' },
      { name: 'import' },
      { name: 'chats' },
      { name: 'settings' },
      { name: 'overview', chatId: 'a b/c' },
      { name: 'who', chatId: 'id-1' },
      { name: 'report', chatId: 'a b/c', part: 'balance' },
      { name: 'report', chatId: 'id-1', part: 'words' },
      { name: 'narrative', chatId: 'a b/c' },
      { name: 'consent', chatId: 'a b/c' },
      { name: 'start' },
      { name: 'guide', app: 'whatsapp' },
      { name: 'history' },
      { name: 'history-item', id: 'a b' },
      { name: 'reply', step: 'write' },
      { name: 'reply', step: 'send' },
      { name: 'reply', step: 'options' },
      { name: 'reply', step: 'picture' },
      { name: 'reply-from', chatId: 'a b/c' },
    ];
    for (const r of routes) expect(parseRoute(routeHref(r))).toEqual(r);
  });

  it('never contains a path, only a hash, so it works under any mount point', () => {
    expect(routeHref({ name: 'overview', chatId: 'x' }).startsWith('#/')).toBe(true);
  });
});

describe('navigation', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '#/');
  });

  function Where() {
    const route = useRoute();
    return <p>{route.name}</p>;
  }

  it('re-renders subscribers when the hash changes', async () => {
    const { container } = render(<Where />);
    expect(container.textContent).toBe('home');
    await act(async () => {
      navigate({ name: 'settings' });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(container.textContent).toBe('settings');
  });

  it('replaces without adding a history entry', async () => {
    const { container } = render(<Where />);
    const before = window.history.length;
    await act(async () => {
      navigate({ name: 'import' }, { replace: true });
    });
    expect(container.textContent).toBe('import');
    expect(window.history.length).toBe(before);
  });
});
