import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '../test/render';
import { Crash } from './Crash';

function Broken(): never {
  throw new Error('a screen bug');
}

afterEach(() => vi.restoreAllMocks());

describe('Crash', () => {
  it('shows its children when nothing is wrong', () => {
    const { container } = render(
      <Crash lang="en" resetKey="#/">
        <p>fine</p>
      </Crash>,
    );
    expect(container.textContent).toBe('fine');
  });

  it('says a screen broke, that the chats are still there, and offers a reload', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <Crash lang="en" resetKey="#/chat/x">
        <Broken />
      </Crash>,
    );
    const alert = container.querySelector('[role="alert"]')!;
    expect(alert.querySelector('h1')!.textContent).toBe('Something broke on this screen.');
    expect(alert.querySelector('p')!.textContent).toBe('Your chats are still on this device. Reload to carry on.');
    expect(alert.querySelector('button')!.textContent).toBe('Reload');
  });

  it('speaks the interface language', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <Crash lang="es" resetKey="#/">
        <Broken />
      </Crash>,
    );
    expect(container.querySelector('button')!.textContent).toBe('Recargar');
  });

  it('gives the next screen a chance when the address changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(
      <Crash lang="en" resetKey="#/chat/x">
        <Broken />
      </Crash>,
    );
    expect(view.container.querySelector('[role="alert"]')).not.toBeNull();
    view.rerender(
      <Crash lang="en" resetKey="#/settings">
        <p>settings</p>
      </Crash>,
    );
    expect(view.container.textContent).toBe('settings');
  });
});
