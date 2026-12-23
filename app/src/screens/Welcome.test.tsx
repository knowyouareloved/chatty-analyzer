import { beforeEach, describe, expect, it } from 'vitest';
import { renderScreen, testServices } from '../test/app';
import { click, settle } from '../test/render';
import { Welcome } from './Welcome';
import { en, es, ja } from '../i18n/copy.generated';

beforeEach(() => {
  window.history.replaceState(null, '', '#/');
});

describe('first run', () => {
  it('makes the privacy promise before asking for anything', () => {
    const { container } = renderScreen(<Welcome />);
    expect(container.querySelector('h1')!.textContent).toBe('See what your chat actually says.');
    const facts = Array.from(container.querySelectorAll('.facts li')).map((li) => li.textContent);
    expect(facts).toEqual([
      'Your chat is read and counted here, on this device. RUMU sends nothing on its own.',
      'No account, no analytics, no ads.',
      en['promise.other'],
      'You can delete everything at any time, in Settings.',
    ]);
    // The promise comes before the form in reading order.
    const promise = container.querySelector('.card--sunk')!;
    const form = container.querySelector('form')!;
    expect(promise.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('starts with the box empty and no error', () => {
    const { container } = renderScreen(<Welcome />);
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('does not let anyone past the age gate without ticking it, and says why', async () => {
    const view = renderScreen(<Welcome />);
    click(view.container.querySelector('button[type="submit"]'));
    await settle();
    const box = view.container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    const alert = view.container.querySelector('[role="alert"]')!;
    expect(alert.textContent).toBe(en['age.error']);
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(box.getAttribute('aria-describedby')).toContain(alert.id);
    expect(document.activeElement).toBe(box);
    expect(view.settingsSet).toEqual([]);
    expect(window.location.hash).toBe('#/');
  });

  it('clears the error as soon as the box is ticked', async () => {
    const view = renderScreen(<Welcome />);
    click(view.container.querySelector('button[type="submit"]'));
    click(view.container.querySelector('input[type="checkbox"]'));
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('stores the confirmation on the device and moves on to the start screen', async () => {
    const view = renderScreen(<Welcome />);
    click(view.container.querySelector('input[type="checkbox"]'));
    click(view.container.querySelector('button[type="submit"]'));
    await settle();
    expect(view.settingsSet).toHaveLength(1);
    // Which age was confirmed is kept, so a later change of it can ask again.
    expect((await view.services.storage.getSettings()).ageConfirmed).toEqual({ age: 18, at: expect.any(Number) as number });
    expect(window.location.hash).toBe('#/start');
  });

  it('speaks Japanese and Spanish with the exact words', () => {
    expect(renderScreen(<Welcome />, { lang: 'ja' }).container.querySelector('h1')!.textContent).toBe('そのトーク、数字で見てみよう。');
    expect(renderScreen(<Welcome />, { lang: 'es' }).container.querySelector('label strong')!.textContent).toBe(es['age.check']);
  });

  it('confirms a delete-everything that just happened', () => {
    const { container } = renderScreen(<Welcome />, { justDeleted: 'everything' });
    expect(container.querySelector('.banner--good')!.textContent).toBe('Everything was deleted.');
  });

  it('never says that when something is left: it says what, and how to get rid of it', () => {
    for (const lang of ['en', 'es', 'ja'] as const) {
      const words = { en, es, ja }[lang];
      const { container } = renderScreen(<Welcome />, { justDeleted: 'all but shared', lang });
      expect(container.textContent).not.toContain(words['settings.delete.done']);
      const said = container.querySelector('.banner--bad')!.textContent!;
      expect(said).toContain(words['settings.delete.left.title']);
      expect(said).toContain(words['settings.delete.left.body']);
    }
  });

  it('says so when the device cannot keep the answer, instead of doing nothing', async () => {
    const services = testServices();
    services.storage.setSetting = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    const { container } = renderScreen(<Welcome />, { services });
    click(container.querySelector('input[type="checkbox"]'));
    click(container.querySelector('button[type="submit"]'));
    await settle();
    expect(container.querySelector('[role="alert"]')!.textContent).toContain(en['err.storage.title']);
    expect(window.location.hash).toBe('#/');
  });
});
