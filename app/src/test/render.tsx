import type { ReactElement } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach } from 'vitest';

// A very small stand-in for a testing library: mount into a real DOM node, wrap updates in
// act(), and clean up after each test. Queries are plain DOM queries on `container`.
const mounted: { root: Root; container: HTMLElement }[] = [];

export interface Rendered {
  container: HTMLElement;
  rerender(ui: ReactElement): void;
  unmount(): void;
}

export function render(ui: ReactElement): Rendered {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  const entry = { root, container };
  mounted.push(entry);
  return {
    container,
    rerender: (next) => act(() => root.render(next)),
    unmount: () => {
      const i = mounted.indexOf(entry);
      if (i >= 0) mounted.splice(i, 1);
      act(() => root.unmount());
      container.remove();
    },
  };
}

export function click(el: Element | null): void {
  if (!el) throw new Error('click(): element not found');
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

export function press(el: Element | null, key: string): void {
  if (!el) throw new Error('press(): element not found');
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

/** Let pending promises and effects settle inside act().
 *
 *  A fixed number of turns is a guess about how long storage takes, and the guess was wrong on
 *  a slow machine. So this waits until the page has stopped changing: at least `times` turns,
 *  then on until the document has been the same for `times` turns in a row. */
export async function settle(times = 3): Promise<void> {
  let last = document.body.innerHTML;
  let quiet = 0;
  for (let i = 0; i < 500 && quiet < times; i++) {
    await tick();
    const now = document.body.innerHTML;
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
}

/** Wait for something specific instead of for quiet. Fails with `what` if it never comes. */
export async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 2000; i++) {
    if (check()) return;
    await tick();
  }
  throw new Error(`until(): still waiting for ${what}`);
}

afterEach(() => {
  while (mounted.length) {
    const m = mounted.pop()!;
    act(() => m.root.unmount());
    m.container.remove();
  }
});
