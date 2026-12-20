// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs build script, no types
import { parseCopy, renderModule } from '../../scripts/copy-table.mjs';
import { en, es, ja } from './copy.generated';

// Tests run with the app package as the working directory.
const PRODUCT_MD = resolve(process.cwd(), '../docs/PRODUCT.md');
const GENERATED = resolve(process.cwd(), 'src/i18n/copy.generated.ts');

describe('copy from docs/PRODUCT.md', () => {
  it('is exactly what the document says (run `npm run copy -w app` if this fails)', () => {
    const fresh = renderModule(parseCopy(readFileSync(PRODUCT_MD, 'utf8')));
    expect(readFileSync(GENERATED, 'utf8')).toBe(fresh);
  });

  it('has the same keys in every language and no empty string', () => {
    const keys = Object.keys(en).sort();
    expect(Object.keys(es).sort()).toEqual(keys);
    expect(Object.keys(ja).sort()).toEqual(keys);
    for (const table of [en, es, ja]) {
      for (const [key, value] of Object.entries(table)) expect(value, key).not.toBe('');
    }
  });

  it('uses the same placeholders in every language', () => {
    const holes = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(holes(es[key]), key).toEqual(holes(en[key]));
      expect(holes(ja[key]), key).toEqual(holes(en[key]));
    }
  });

  it('follows the tone rules: no exclamation marks, no emoji in interface copy', () => {
    for (const table of [en, es, ja]) {
      for (const [key, value] of Object.entries(table)) {
        expect(value, key).not.toMatch(/[!¡！]/);
        expect(value, key).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });
});
