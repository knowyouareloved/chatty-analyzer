// A study's numbers go to eval/results/study-<name>.json, so that a change shows in the diff.
import { mkdirSync, writeFileSync } from 'node:fs';

export function save(name: string, value: unknown): void {
  const dir = new URL('../../results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`study-${name}.json`, dir), JSON.stringify(value, null, 1) + '\n');
}
