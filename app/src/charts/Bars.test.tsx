import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Bars } from './Bars';

const bars = [
  { key: '1', value: 40 },
  { key: '2', value: 0 },
  { key: '3', value: 95 },
];

const draw = () =>
  render(<Bars id="w" bars={bars} peak="3" tickLabel={(k) => `d${k}`} axisLabel={(v) => String(v)} alt="Bar chart of three days." />)
    .container;

describe('Bars', () => {
  it('is one image named by its sentence', () => {
    const svg = draw().querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelector('title')!.textContent).toBe('Bar chart of three days.');
    for (const g of Array.from(svg.querySelectorAll(':scope > g'))) expect(g.getAttribute('aria-hidden')).toBe('true');
  });

  it('labels every bar and draws nothing for a zero', () => {
    const c = draw();
    expect(Array.from(c.querySelectorAll('text.axis[text-anchor="middle"]')).map((t) => t.textContent)).toEqual(['d1', 'd2', 'd3']);
    expect(c.querySelectorAll('[data-key="1"] path')).toHaveLength(1);
    expect(c.querySelectorAll('[data-key="2"] path')).toHaveLength(0);
  });

  it('marks only the peak in the accent colour', () => {
    const c = draw();
    expect(c.querySelector('[data-key="3"] path')!.getAttribute('class')).toBe('mark mark--peak');
    expect(c.querySelector('[data-key="1"] path')!.getAttribute('class')).toBe('mark');
  });

  it('has a round axis: 0, 50, 100', () => {
    const axis = Array.from(draw().querySelectorAll('text.axis[text-anchor="end"]')).map((t) => t.textContent);
    expect(axis).toEqual(['0', '50', '100']);
  });
});
