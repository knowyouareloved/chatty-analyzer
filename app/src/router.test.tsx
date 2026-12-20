import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { navigate, parseRoute, routeHref, sameRoute, useRoute, type Route } from './router';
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
    ['#/chat', { name: 'not-found' }],
    ['#/chat/abc/else', { name: 'not-found' }],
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

  it('compares routes by where they lead', () => {
    expect(sameRoute({ name: 'overview', chatId: 'a' }, { name: 'overview', chatId: 'a' })).toBe(true);
    expect(sameRoute({ name: 'overview', chatId: 'a' }, { name: 'who', chatId: 'a' })).toBe(false);
    expect(sameRoute({ name: 'home' }, { name: 'not-found' })).toBe(false);
  });
});
