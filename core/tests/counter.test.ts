import { describe, expect, it } from 'vitest';
import { Counter } from '../src/counter';

describe('Counter (Python collections.Counter)', () => {
  it('counts and returns 0 for a key it has not seen', () => {
    const c = new Counter();
    c.add('a');
    c.add('a');
    c.add('b', 5);
    expect([c.get('a'), c.get('b'), c.get('zzz'), c.size]).toEqual([2, 5, 0, 2]);
  });
  it('most_common: highest first, ties in first-seen order', () => {
    const c = new Counter();
    for (const w of ['pasta', 'ok', 'sure', 'ok', 'pasta', 'later', 'tired']) c.add(w);
    // Python: Counter(['pasta','ok','sure','ok','pasta','later','tired']).most_common()
    expect(c.mostCommon()).toEqual([['pasta', 2], ['ok', 2], ['sure', 1], ['later', 1], ['tired', 1]]);
    expect(c.mostCommon(3)).toEqual([['pasta', 2], ['ok', 2], ['sure', 1]]);
    expect(c.mostCommon(0)).toEqual([]);
  });
  it('dict(): keys in first-seen order, which is the order JSON shows', () => {
    const c = new Counter();
    c.add('B');
    c.add('A', 3);
    c.add('B');
    expect(JSON.stringify(c.toObject())).toBe('{"B":2,"A":3}');
  });
  it('keeps an entry created by adding zero, like `c[k] += 0`', () => {
    const c = new Counter();
    c.add('A', 0);
    expect(c.toObject()).toEqual({ A: 0 });
  });
});
