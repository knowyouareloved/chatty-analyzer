// Python's collections.Counter, as far as the reference uses it: counts that remember the
// order keys were first seen in, which is also how ties are ordered by most_common().

export class Counter<K extends string | number = string> {
  private readonly counts = new Map<K, number>();

  add(key: K, by = 1): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + by);
  }

  get(key: K): number {
    return this.counts.get(key) ?? 0;
  }

  get size(): number {
    return this.counts.size;
  }

  /** Keys in first-seen order. */
  keys(): K[] {
    return [...this.counts.keys()];
  }

  /** `Counter.most_common(n)`: highest count first; equal counts stay in first-seen order. */
  mostCommon(n?: number): [K, number][] {
    const all = [...this.counts.entries()].sort((x, y) => y[1] - x[1]);
    return n === undefined ? all : all.slice(0, n);
  }

  /** `dict(counter)`: a plain object with keys in first-seen order. */
  toObject(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.counts) out[String(k)] = v;
    return out;
  }
}
