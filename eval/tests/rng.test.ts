import { describe, expect, it } from 'vitest';
import { rng } from '../src/rng';

describe('rng', () => {
  it('gives the same numbers for the same seed, and others for another', () => {
    const a = rng(7);
    const b = rng(7);
    const c = rng(8);
    const seqA = Array.from({ length: 20 }, () => a.next());
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 20 }, () => c.next())).not.toEqual(seqA);
  });
  it('stays in range and is roughly even', () => {
    const r = rng(1);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[r.below(4)]!++;
    for (const n of counts) expect(n).toBeGreaterThan(850);
    expect(r.pick(['x'])).toBe('x');
    expect(r.chance(0)).toBe(false);
    expect(r.chance(1)).toBe(true);
  });
});
