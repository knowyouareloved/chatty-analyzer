import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { pill, splitPills } from './scale';
import { SplitBar } from './SplitBar';

const draw = (you: number, them: number) =>
  render(<SplitBar id="s" you={you} them={them} alt="You wrote 41 of 100 messages." />).container;

describe('SplitBar', () => {
  it('is one image named by its sentence, its marks hidden from assistive tech', () => {
    const svg = draw(41, 59).querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(document.getElementById(svg.getAttribute('aria-labelledby')!)!.textContent).toBe('You wrote 41 of 100 messages.');
    expect(svg.querySelector('g')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws you first, then them, in proportion', () => {
    const c = draw(41, 59);
    const expected = splitPills(0.41, 320, 0, 14);
    expect(c.querySelector('.mark-a')!.getAttribute('d')).toBe(expected.a);
    expect(c.querySelector('.mark-b')!.getAttribute('d')).toBe(expected.b);
  });

  it('draws one stroke when one person has everything, and none for nothing', () => {
    const all = draw(5, 0);
    expect(all.querySelector('.mark-a')!.getAttribute('d')).toBe(pill(0, 320, 0, 14));
    expect(all.querySelector('.mark-b')).toBeNull();
    expect(draw(0, 0).querySelectorAll('path')).toHaveLength(0);
  });
});
