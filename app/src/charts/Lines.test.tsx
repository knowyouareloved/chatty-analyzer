import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Lines } from './Lines';
import { frameFor, linePath } from './scale';

const series = [
  { key: '2025-01', you: 6, them: 5, total: 11 },
  { key: '2025-02', you: 0, them: 2, total: 2 },
  { key: '2025-03', you: 9, them: 4, total: 13 },
];

const draw = (points = series) =>
  render(
    <Lines id="l" series={points} ticks={new Set(['2025-01', '2025-03'])} tickLabel={(k) => k.slice(5)} axisLabel={String} alt="Line chart of three months." />,
  ).container;

describe('Lines', () => {
  it('is one image named by its sentence', () => {
    const svg = draw().querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelector('title')!.textContent).toBe('Line chart of three months.');
    for (const g of Array.from(svg.querySelectorAll(':scope > g'))) expect(g.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws one line per person on a shared round axis', () => {
    const c = draw();
    const frame = frameFor(320);
    expect(c.querySelector('.line-a')!.getAttribute('d')).toBe(linePath([6, 0, 9], 10, frame));
    expect(c.querySelector('.line-b')!.getAttribute('d')).toBe(linePath([5, 2, 4], 10, frame));
    expect(Array.from(c.querySelectorAll('text.axis[text-anchor="end"]')).map((t) => t.textContent)).toEqual(['0', '5', '10']);
  });

  it('puts a dot on every point of a short series, so one month is still visible', () => {
    expect(draw().querySelectorAll('circle')).toHaveLength(6);
    expect(draw([series[0]!]).querySelectorAll('circle')).toHaveLength(2);
  });

  it('drops the dots when there are many points', () => {
    const long = Array.from({ length: 30 }, (_, i) => ({ key: `k${i}`, you: i, them: 1, total: i + 1 }));
    expect(draw(long).querySelectorAll('circle')).toHaveLength(0);
  });

  it('labels only the ticked points', () => {
    const ticks = Array.from(draw().querySelectorAll('text.axis[text-anchor="middle"]')).map((t) => t.textContent);
    expect(ticks).toEqual(['01', '03']);
  });
});
