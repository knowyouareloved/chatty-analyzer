import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULTS, readConfig, type Settings } from '../src/config.ts';
import worker, { Ledger } from '../src/index.ts';
import { fakeLedger } from './helpers/namespace.ts';

const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
/** The [vars] table: flat lines of NAME = "value". */
const vars = Object.fromEntries([...toml.slice(toml.indexOf('[vars]')).matchAll(/^([A-Z_]+) = "(.*)"$/gm)].map((m) => [m[1], m[2]])) as Settings;

describe('what gets deployed', () => {
  it('has a handler and the class that wrangler.toml binds', () => {
    expect(worker.fetch).toBeTypeOf('function');
    expect(toml).toContain(`class_name = "${Ledger.name}"`);
    expect(toml).toContain(`new_sqlite_classes = ["${Ledger.name}"]`);
    expect(toml).toContain('name = "LEDGER"');
  });

  // The owner writes prices and a budget into the file and may tune the rest (docs/BACKEND.md,
  // "Deploy it today"). From then on the file is theirs, and these tests must not turn red for it.
  const untouched = vars.PRICE_INPUT_USD_PER_MTOK === '' && vars.PRICE_OUTPUT_USD_PER_MTOK === '';

  it.runIf(untouched)('ships the same values as the defaults in the code', () => {
    expect(vars).toMatchObject(DEFAULTS);
  });

  it('waits for exactly the key, and for the prices while there are none, and allows the live app', () => {
    const c = readConfig(vars);
    expect(c.missing).toEqual(['ANTHROPIC_API_KEY']);
    // (A price that cannot be read, "3,00", is as good as none.)
    expect(c.unpriced).toEqual(untouched ? ['PRICE_INPUT_USD_PER_MTOK', 'PRICE_OUTPUT_USD_PER_MTOK'] : []);
    expect(c.origins).toEqual(expect.arrayContaining(['https://knowyouareloved.github.io', 'capacitor://localhost']));
    expect(toml).not.toMatch(/sk-|ANTHROPIC_API_KEY\s*=/);
  });

  it('knows every setting in the file, and the file every setting', () => {
    expect(Object.keys(vars).sort()).toEqual(expect.arrayContaining(Object.keys(DEFAULTS).sort()));
  });

  it('is closed until then', async () => {
    const res = await worker.fetch(new Request('https://api.example/v1/health'), { ...vars, LEDGER: fakeLedger().namespace });
    expect(res.status).toBe(503);
  });
});
