// @vitest-environment node
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MANIFEST, renderServiceWorker, shellList } from './static-files';

describe('web manifest', () => {
  it('uses only relative addresses, so it installs from any sub-path', () => {
    expect(MANIFEST.start_url).toBe('./');
    expect(MANIFEST.scope).toBe('./');
    for (const icon of MANIFEST.icons) expect(icon.src.startsWith('/')).toBe(false);
  });

  it('has 192 and 512 icons for both "any" and "maskable"', () => {
    const have = MANIFEST.icons.map((i) => `${i.purpose} ${i.sizes}`).sort();
    expect(have).toEqual(['any 192x192', 'any 512x512', 'maskable 192x192', 'maskable 512x512']);
  });

  it('points at icons DESIGN actually rendered', () => {
    for (const icon of MANIFEST.icons) {
      const file = icon.src.replace('icons/', '');
      expect(existsSync(resolve(process.cwd(), '../design/brand/png', file)), file).toBe(true);
    }
  });

  it('opens as a standalone app on paper, not on white', () => {
    expect(MANIFEST.display).toBe('standalone');
    expect(MANIFEST.background_color).toBe('#f6f3ec');
  });
});

describe('service worker shell list', () => {
  it('keeps every built file except source maps and the worker itself', () => {
    expect(shellList(['index.html', 'assets/a.js', 'assets/a.js.map', 'sw.js', 'sample_chat.txt', 'icons/icon-192.png'])).toEqual([
      'assets/a.js',
      'icons/icon-192.png',
      'index.html',
      'sample_chat.txt',
    ]);
  });

  it('is written into the worker with its version', () => {
    const out = renderServiceWorker("const VERSION = '__VERSION__';\nconst SHELL = /* __SHELL__ */ [];", ['index.html'], 'abc123');
    expect(out).toBe("const VERSION = 'abc123';\nconst SHELL = [\"index.html\"];");
  });
});
