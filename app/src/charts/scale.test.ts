import { describe, expect, it } from 'vitest';
import { barSlot, fitsPairs, flatBar, FRAME, frameFor, linePath, looseAxis, niceAxis, pairedBars, roundTopBar, stackedBar, xCentre, yFor } from './scale';

describe('niceAxis', () => {
  it.each([
    [1093, 1200, 600],
    [1138, 1200, 600],
    [1200, 1200, 600],
    [1201, 1600, 800],
    [67, 80, 40],
    [9, 10, 5],
    [5, 6, 3],
    [3, 4, 2],
    [2, 2, 1],
    [1, 2, 1],
    [100, 100, 50],
    [45000, 50000, 25000],
    [24, 30, 15], // not 40: a chart whose tallest bar is 24 must not be half empty
    [21, 30, 15],
    [240, 300, 150],
    [2700, 3000, 1500],
  ])('max %i -> top %i, middle %i', (max, top, mid) => {
    expect(niceAxis(max)).toEqual({ top, mid });
  });

  it('never returns a top below the data or a fractional gridline', () => {
    for (let max = 1; max < 5000; max += 7) {
      const { top, mid } = niceAxis(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(Number.isInteger(mid)).toBe(true);
      expect(top).toBe(mid * 2);
    }
  });

  it('never leaves more than two fifths of the chart above the tallest bar', () => {
    for (let max = 4; max < 20000; max += 1) expect(max / niceAxis(max).top, String(max)).toBeGreaterThan(0.6);
  });

  it('gives a usable axis for an empty chart', () => {
    expect(niceAxis(0)).toEqual({ top: 2, mid: 1 });
    expect(niceAxis(Number.NaN)).toEqual({ top: 2, mid: 1 });
  });
});

describe('bar geometry', () => {
  it('places 15 monthly bars exactly where the mockup has them', () => {
    const first = barSlot(0, 15);
    expect(first.width).toBe(14);
    expect(first.x).toBeCloseTo(36.47, 2);
    expect(barSlot(14, 15).x).toBeCloseTo(301.53, 2);
  });

  it('places 24 hourly bars exactly where the mockup has them', () => {
    const noon = barSlot(12, 24);
    expect(noon.width).toBeCloseTo(8.83, 2);
    expect(noon.x).toBeCloseTo(177.5, 2);
  });

  it('keeps every bar inside the frame, however many there are', () => {
    for (const n of [1, 2, 24, 60, 120]) {
      const a = barSlot(0, n);
      const z = barSlot(n - 1, n);
      expect(a.x).toBeGreaterThanOrEqual(FRAME.left);
      expect(z.x + z.width).toBeLessThanOrEqual(FRAME.right + 1e-9);
    }
  });

  it('draws at the width it is given, keeping the mockup margins, with bars that grow but never touch', () => {
    const wide = frameFor(560);
    expect(wide).toMatchObject({ width: 560, left: 34, right: 558, height: 172 });
    const a = barSlot(0, 15, wide);
    const b = barSlot(1, 15, wide);
    expect(a.width).toBeGreaterThan(14);
    expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(3);
    expect(barSlot(14, 15, wide).x + a.width).toBeLessThanOrEqual(wide.right);
    expect(frameFor(40).width).toBe(160);
  });

  it('never lets a lone bar become a slab', () => {
    expect(barSlot(0, 1, frameFor(560)).width).toBe(28);
    expect(barSlot(0, 1).width).toBe(28);
  });

  it('maps values to y: zero at the baseline, the axis top at the top', () => {
    expect(yFor(0, 1200)).toBe(FRAME.bottom);
    expect(yFor(1200, 1200)).toBe(FRAME.top);
    expect(yFor(600, 1200)).toBe(79);
    expect(yFor(-5, 1200)).toBe(FRAME.bottom);
  });

  it('draws flat and round-topped bars as closed paths', () => {
    expect(flatBar(10, 14, 150, 100)).toBe('M10 150V100h14V150z');
    expect(roundTopBar(10, 14, 150, 100)).toBe('M10 150V107a7 7 0 0 1 7 -7h0a7 7 0 0 1 7 7V150z');
  });

  it('shrinks the round top for a bar shorter than its radius', () => {
    expect(roundTopBar(10, 14, 150, 147)).toBe('M10 150V150a3 3 0 0 1 3 -3h8a3 3 0 0 1 3 3V150z');
    expect(roundTopBar(10, 14, 150, 150)).toBe(flatBar(10, 14, 150, 150));
  });
});

describe('stackedBar', () => {
  it('puts "you" at the bottom with a flat top and "them" above with the round top', () => {
    const bar = stackedBar(0, 15, 239, 230, 1200);
    expect(bar.you).toMatch(/^M36\.47 150V121\.72h14V150z$/);
    expect(bar.them).toMatch(/^M36\.47 120\.22V/);
    expect(bar.them).toContain('a7 7 0 0 1 7 -7');
  });

  it('gives "you" the round top when the other person wrote nothing', () => {
    const bar = stackedBar(0, 15, 300, 0, 1200);
    expect(bar.them).toBeNull();
    expect(bar.you).toContain('a7 7 0 0 1');
  });

  it('draws only "them" from the baseline when you wrote nothing', () => {
    const bar = stackedBar(0, 15, 0, 300, 1200);
    expect(bar.you).toBeNull();
    expect(bar.them).toMatch(/^M36\.47 150V/);
  });

  it('draws nothing for an empty month', () => {
    expect(stackedBar(3, 15, 0, 0, 1200)).toEqual({ you: null, them: null });
  });
});

describe('pairedBars', () => {
  const x0 = (path: string) => Number(/^M([\d.]+) /.exec(path)![1]);

  it('puts you on the left and them on the right, 1.5 apart, each at most 10 wide', () => {
    const frame = frameFor(360);
    const pair = pairedBars(0, 6, 10, 20, 20, frame);
    expect(x0(pair.them!) - x0(pair.you!)).toBeCloseTo(11.5);
    expect(pair.you).toContain('a5 5 0 0 1 5 -5');
  });

  it('never draws a bar thinner than 3, and leaves a zero out', () => {
    const frame = frameFor(240);
    const pair = pairedBars(2, 17, 4, 0, 10, frame);
    expect(pair.them).toBeNull();
    expect(pair.you).toContain('a1.5 1.5 0 0 1 1.5 -1.5');
  });

  it('fits only while a slot is at least 12 wide', () => {
    expect(fitsPairs(15, frameFor(320))).toBe(true); // 18.9 a slot
    expect(fitsPairs(24, frameFor(320))).toBe(false); // 11.8 a slot
    expect(fitsPairs(36, frameFor(390))).toBe(false);
  });
});

describe('linePath', () => {
  it('goes through the centre of each slot at the height of its value', () => {
    const frame = frameFor(320);
    const path = linePath([0, 10], 10, frame);
    expect(path).toBe(`M${xCentre(0, 2, frame)} ${frame.bottom}L${xCentre(1, 2, frame)} ${frame.top}`);
    expect(xCentre(0, 2, frame)).toBe(frame.left + (frame.right - frame.left) / 4);
  });

  it('is empty when there is nothing to draw', () => {
    expect(linePath([], 10)).toBe('');
  });
});

describe('looseAxis', () => {
  it('gives small averages a top of 2 and larger ones a round axis', () => {
    expect(looseAxis(0.4)).toEqual({ top: 2, mid: 1 });
    expect(looseAxis(10.5)).toEqual(niceAxis(10.5));
  });
});
