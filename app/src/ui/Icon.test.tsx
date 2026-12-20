import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Icon, type IconName } from './Icon';

const names: IconName[] = [
  'device', 'check', 'file', 'paste', 'chart', 'chats', 'settings', 'care', 'chevron', 'trash',
  'info', 'alert', 'plus', 'globe', 'dot', 'no-cloud', 'refresh',
];

describe('Icon', () => {
  it.each(names)('%s draws something and hides itself from assistive tech', (name) => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(svg.children.length).toBeGreaterThan(0);
  });

  it('uses the pen: current colour, 2 px, round ends, no fill', () => {
    const { container } = render(<Icon name="check" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('stroke-width')).toBe('2');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.getAttribute('fill')).toBe('none');
  });
});
