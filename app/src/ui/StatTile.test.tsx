import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Stats, StatTile } from './StatTile';

describe('StatTile', () => {
  it('ties the number to its label as a description list entry', () => {
    const { container } = render(
      <Stats>
        <StatTile value="11,739" label="Messages" wide />
      </Stats>,
    );
    expect(container.querySelector('dl.stats')).not.toBeNull();
    const tile = container.querySelector('.stat')!;
    expect(tile.className).toBe('stat stat--wide');
    expect(tile.querySelector('dt')?.textContent).toBe('Messages');
    expect(tile.querySelector('dd.stat__value')?.textContent).toBe('11,739');
  });

  it('reads label before number in the DOM', () => {
    const { container } = render(<StatTile value="5" unit="min" label="Median reply" />);
    const tile = container.querySelector('.stat')!;
    expect(tile.children[0]!.tagName).toBe('DT');
    expect(tile.querySelector('.stat__unit')?.textContent).toBe('min');
  });

  it('draws the you/them split and prints both numbers as text', () => {
    const { container } = render(
      <StatTile value="41%" label="Your share" split={41} legend={{ you: 'You 41%', them: 'Maya 59%' }} />,
    );
    const stroke = container.querySelector<HTMLElement>('.stat__split')!;
    expect(stroke.style.getPropertyValue('--a')).toBe('41');
    expect(stroke.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.stat__legend .you')?.textContent).toBe('You 41%');
    expect(container.querySelector('.stat__legend .them')?.textContent).toBe('Maya 59%');
  });

  it('clamps a split outside 0..100', () => {
    const { container } = render(
      <StatTile value="x" label="l" split={140} />,
    );
    expect(container.querySelector<HTMLElement>('.stat__split')!.style.getPropertyValue('--a')).toBe('100');
  });

  it('can name a pair of numbers without drawing a stroke', () => {
    const { container } = render(<StatTile value="172" unit="/ 239" label="conversations started" legend={{ you: 'You', them: 'Maya' }} />);
    expect(container.querySelector('.stat__split')).toBeNull();
    expect(container.querySelector('.stat__legend')!.textContent).toBe('YouMaya');
  });

  it('adds a plain sentence under the number when given one', () => {
    const { container } = render(
      <StatTile value="208" unit="days" label="Longest streak">
        Every day from 12 Mar to 5 Oct.
      </StatTile>,
    );
    expect(container.querySelector('.stat__note')?.textContent).toBe('Every day from 12 Mar to 5 Oct.');
  });
});
