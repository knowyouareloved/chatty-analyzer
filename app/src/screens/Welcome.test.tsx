import { beforeEach, describe, expect, it } from 'vitest';
import { renderScreen } from '../test/app';
import { click, settle } from '../test/render';
import { Welcome } from './Welcome';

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
      'The other person never agreed to this. So their messages stay here too, unless you see the exact text and agree to send it for a written report.',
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
    expect(alert.textContent).toBe('Tick the box to confirm you are 17 or older.');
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

  it('stores the confirmation on the device and moves on to import', async () => {
    const view = renderScreen(<Welcome />);
    click(view.container.querySelector('input[type="checkbox"]'));
    click(view.container.querySelector('button[type="submit"]'));
    await settle();
    expect(view.settingsSet).toHaveLength(1);
    expect(view.settingsSet[0]![0]).toBe('ageConfirmedAt');
    expect(typeof view.settingsSet[0]![1]).toBe('number');
    expect((await view.services.storage.getSettings()).ageConfirmedAt).toBeTypeOf('number');
    expect(window.location.hash).toBe('#/import');
  });

  it('speaks Japanese and Spanish with the exact words', () => {
    expect(renderScreen(<Welcome />, { lang: 'ja' }).container.querySelector('h1')!.textContent).toBe('そのトーク、数字で見てみよう。');
    expect(renderScreen(<Welcome />, { lang: 'es' }).container.querySelector('label strong')!.textContent).toBe('Tengo 17 años o más.');
  });

  it('confirms a delete-everything that just happened', () => {
    const { container } = renderScreen(<Welcome />, { justDeleted: true });
    expect(container.querySelector('.banner--good')!.textContent).toBe('Everything was deleted.');
  });
});
