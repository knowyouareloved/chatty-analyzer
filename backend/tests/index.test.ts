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

  it('ships the same values as the defaults in the code', () => {
    expect(vars).toMatchObject(DEFAULTS);
  });

  it('as committed, waits for exactly the key and the two prices, and allows the live app', () => {
    const c = readConfig(vars);
    expect(c.missing).toEqual(['ANTHROPIC_API_KEY']);
    expect(c.unpriced).toEqual(['PRICE_INPUT_USD_PER_MTOK', 'PRICE_OUTPUT_USD_PER_MTOK']);
    expect(c.origins).toEqual(['https://knowyouareloved.github.io', 'capacitor://localhost']);
    expect(toml).not.toMatch(/sk-|ANTHROPIC_API_KEY\s*=/);
  });

  it('is closed until then', async () => {
    const res = await worker.fetch(new Request('https://api.example/v1/health'), { ...vars, LEDGER: fakeLedger().namespace });
    expect(res.status).toBe(503);
  });
});
