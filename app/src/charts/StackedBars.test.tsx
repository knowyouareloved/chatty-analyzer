import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { StackedBars } from './StackedBars';

const series = [
  { key: 'a', you: 230, them: 239, total: 469 },
  { key: 'b', you: 0, them: 0, total: 0 },
  { key: 'c', you: 725, them: 368, total: 1093 },
];

function draw() {
  return render(
    <StackedBars
      id="t"
      series={series}
      ticks={new Set(['a', 'c'])}
      tickLabel={(k) => k.toUpperCase()}
      axisLabel={(v) => `${v}`}
      alt="Bar chart of three things."
    />,
  ).container;
}

describe('StackedBars', () => {
  it('is one image named by its sentence', () => {
    const svg = draw().querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    const title = svg.querySelector('title')!;
    expect(svg.getAttribute('aria-labelledby')).toBe(title.id);
    expect(title.textContent).toBe('Bar chart of three things.');
    expect(svg.getAttribute('viewBox')).toBe('0 0 320 172');
  });

  it('hides the marks, gridlines and labels from assistive tech', () => {
    const svg = draw().querySelector('svg')!;
    for (const g of Array.from(svg.querySelectorAll(':scope > g'))) expect(g.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws three gridlines labelled 0, middle and top', () => {
    const c = draw();
    expect(c.querySelectorAll('line.grid')).toHaveLength(3);
    const axis = Array.from(c.querySelectorAll('text.axis[text-anchor="end"]')).map((t) => t.textContent);
    expect(axis).toEqual(['0', '600', '1200']);
  });

  it('draws a you-mark and a them-mark per bar, and nothing for an empty one', () => {
    const c = draw();
    expect(c.querySelectorAll('[data-key="a"] path')).toHaveLength(2);
    expect(c.querySelector('[data-key="a"] .mark-a')).not.toBeNull();
    expect(c.querySelector('[data-key="a"] .mark-b')).not.toBeNull();
    expect(c.querySelectorAll('[data-key="b"] path')).toHaveLength(0);
  });

  it('labels only the ticked bars', () => {
    const labels = Array.from(draw().querySelectorAll('text.axis[text-anchor="middle"]')).map((t) => t.textContent);
    expect(labels).toEqual(['A', 'C']);
  });

  it('draws "you" below "them"', () => {
    const c = draw();
    const you = c.querySelector('[data-key="c"] .mark-a')!.getAttribute('d')!;
    const them = c.querySelector('[data-key="c"] .mark-b')!.getAttribute('d')!;
    const startY = (d: string) => Number(/^M[\d.]+ ([\d.]+)/.exec(d)![1]);
    expect(startY(you)).toBe(150);
    expect(startY(them)).toBeLessThan(startY(you));
  });

  it('can use a fixed axis and cut a half-way line through every bar that exists', () => {
    const shares = [
      { key: 'a', you: 49, them: 51, total: 100 },
      { key: 'b', you: 0, them: 0, total: 0 },
    ];
    const c = render(
      <StackedBars id="s" series={shares} ticks={new Set()} tickLabel={String} axisLabel={(v) => `${v}%`} alt="Shares." axisTop={100} half />,
    ).container;
    expect(Array.from(c.querySelectorAll('text.axis[text-anchor="end"]')).map((t) => t.textContent)).toEqual(['0%', '50%', '100%']);
    expect(c.querySelectorAll('[data-key="a"] line.half')).toHaveLength(1);
    expect(c.querySelectorAll('[data-key="b"] line.half')).toHaveLength(0);
    const line = c.querySelector('line.half')!;
    expect(line.getAttribute('y1')).toBe('79');
  });
});
