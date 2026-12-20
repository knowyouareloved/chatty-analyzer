import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Banner } from './Banner';

describe('Banner', () => {
  it('is a polite status with an info sign by default', () => {
    const { container } = render(<Banner>Stored on this device only.</Banner>);
    const b = container.querySelector('.banner')!;
    expect(b.className).toBe('banner');
    expect(b.getAttribute('role')).toBe('status');
    expect(b.querySelector('svg')!.getAttribute('data-icon')).toBe('info');
    expect(b.textContent).toBe('Stored on this device only.');
  });

  it('says good news politely with a check', () => {
    const { container } = render(<Banner tone="good" title="Everything was deleted." />);
    const b = container.querySelector('.banner')!;
    expect(b.className).toBe('banner banner--good');
    expect(b.getAttribute('role')).toBe('status');
    expect(b.querySelector('svg')!.getAttribute('data-icon')).toBe('check');
    expect(b.querySelector('.banner__title')!.textContent).toBe('Everything was deleted.');
  });

  it('interrupts for failures and carries an action', () => {
    const { container } = render(
      <Banner tone="bad" title="That file is not a chat export." action={<button>Try again</button>}>
        Nothing was stored or sent.
      </Banner>,
    );
    const b = container.querySelector('.banner')!;
    expect(b.getAttribute('role')).toBe('alert');
    expect(b.querySelector('svg')!.getAttribute('data-icon')).toBe('notice');
    expect(b.querySelector('.banner__action button')!.textContent).toBe('Try again');
    expect(b.textContent).toContain('Nothing was stored or sent.');
  });
});
