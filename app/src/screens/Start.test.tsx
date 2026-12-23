import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen, testNarrator, testServices, words } from '../test/app';
import { click, until } from '../test/render';
import { Guide, likelyDevice } from './Guide';
import { Start } from './Start';

const t = words();
beforeEach(() => window.history.replaceState(null, '', '#/start'));
afterEach(() => vi.unstubAllGlobals());
const doors = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-door]')).map((d) => d.getAttribute('data-door'));

describe('where to start', () => {
  it('offers three ways in, and asks the service nothing', () => {
    const narrator = testNarrator();
    const { container } = renderScreen(<Start />, { services: testServices({ narrator }) });
    expect(doors(container)).toEqual(['chat', 'reply', 'sample']);
    expect(container.querySelector('[data-door="reply"]')!.getAttribute('href')).toBe('#/reply');
    expect(narrator.healthChecks).toBe(0);
  });

  it('opens the sample at once, with the numbers the right way round', async () => {
    const { container, services } = renderScreen(<Start />);
    click(container.querySelector('[data-door="sample"]'));
    await until(() => window.location.hash.startsWith('#/chat/'), 'the overview');
    const [chat] = await services.storage.listChats();
    expect(chat).toMatchObject({ sample: true, me: 'Leo Brandt' });
    expect((await services.storage.getStats(chat!.id))!.stats.people.B).toBe('Leo Brandt');
  });

  it('shuts the door that would lead nowhere, says why, and puts it last', () => {
    const none = renderScreen(<Start />);
    expect(doors(none.container)).toEqual(['chat', 'sample', 'reply']);
    const door = none.container.querySelector('[data-door="reply"]')!;
    expect(door.tagName).toBe('DIV');
    expect(door.getAttribute('aria-disabled')).toBe('true');
    expect(door.textContent).toContain(t('start.reply.unset'));
  });

  it('opens it again when the connection comes back', () => {
    const connection = { onLine: false };
    vi.stubGlobal('navigator', new Proxy(navigator, { get: (target, key) => (key === 'onLine' ? connection.onLine : Reflect.get(target, key)) }));
    const { container } = renderScreen(<Start />, { services: testServices({ narrator: testNarrator() }) });
    expect(container.querySelector('[data-door="reply"]')!.textContent).toContain(t('start.reply.offline'));
    connection.onLine = true;
    act(() => void window.dispatchEvent(new Event('online')));
    expect(doors(container)).toEqual(['chat', 'reply', 'sample']);
  });
});

describe('export guides', () => {
  it.each([
    ['whatsapp', 4],
    ['line', 3],
    ['telegram', 4],
    ['instagram', 4],
  ] as const)('%s: numbered steps, what goes wrong, and the file picker itself', (app, steps) => {
    for (const lang of ['en', 'es', 'ja'] as const) {
      const { container, unmount } = renderScreen(<Guide app={app} />, { lang });
      expect(container.querySelectorAll('.guide li')).toHaveLength(steps);
      expect(container.querySelector('#trouble')).not.toBeNull();
      expect(container.querySelector('input[type="file"]')).not.toBeNull();
      expect(container.textContent).not.toMatch(/\{[a-z]+\}/);
      unmount();
    }
  });

  it('shows the steps for the phone in hand, and for the other one when asked', () => {
    const { container } = renderScreen(<Guide app="whatsapp" />);
    expect(container.querySelector('.guide')!.textContent).toContain(t('guide.whatsapp.ios.1'));
    click(container.querySelectorAll('.seg input')[1]!);
    expect(container.querySelector('.guide')!.textContent).toContain(t('guide.whatsapp.android.1'));
    expect(likelyDevice('Mozilla/5.0 (Linux; Android 15)')).toBe('android');
    expect(likelyDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe('ios');
    expect(likelyDevice('Mozilla/5.0 (Macintosh)')).toBe('ios');
  });
});
