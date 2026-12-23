// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY, contentSecurityPolicy, MANIFEST, narratorOriginFor, renderServiceWorker, shellList } from './static-files';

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

describe('content security policy of the built page', () => {
  const directives = Object.fromEntries(
    CONTENT_SECURITY_POLICY.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values];
    }),
  );

  it('lets the page talk to its own origin and nothing else', () => {
    // "Private by construction": the browser itself refuses a request to any other host,
    // whatever a future change or a hostile chat tries.
    expect(directives['default-src']).toEqual(["'self'"]);
    expect(directives['connect-src']).toEqual(["'self'"]);
    expect(directives['form-action']).toEqual(["'none'"]);
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/https?:|\*/);
  });

  it('runs only the app\'s own scripts and workers: nothing inline, no eval', () => {
    expect(directives['script-src']).toEqual(["'self'"]);
    expect(directives['worker-src']).toEqual(["'self'"]);
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(CONTENT_SECURITY_POLICY).not.toContain('unsafe-eval');
  });
});

describe('the page itself', () => {
  it('asks browsers not to translate it, which would send the chat on it to a server', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('<html lang="en" translate="no">');
    expect(html).toContain('<meta name="google" content="notranslate" />');
  });
});

describe('content security policy with a narrator backend configured', () => {
  const connect = (policy: string) =>
    policy
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('connect-src'));

  it('adds exactly the backend origin to connect-src and changes nothing else', () => {
    const policy = contentSecurityPolicy('https://api.rumu.example');
    expect(connect(policy)).toBe("connect-src 'self' https://api.rumu.example");
    const others = (p: string) => p.split('; ').filter((d) => !d.startsWith('connect-src'));
    expect(others(policy)).toEqual(others(CONTENT_SECURITY_POLICY));
    expect(policy).not.toContain('*');
  });

  it('is the section-1 policy when no backend is configured', () => {
    expect(contentSecurityPolicy(null)).toBe(CONTENT_SECURITY_POLICY);
    expect(connect(CONTENT_SECURITY_POLICY)).toBe("connect-src 'self'");
  });
});

describe('narratorOriginFor', () => {
  it('is null when VITE_RUMU_API is unset or empty', () => {
    expect(narratorOriginFor(undefined)).toBeNull();
    expect(narratorOriginFor('')).toBeNull();
    expect(narratorOriginFor('  ')).toBeNull();
  });

  it('reduces the base address to its origin: no path, no trailing slash', () => {
    expect(narratorOriginFor('https://api.rumu.example/')).toBe('https://api.rumu.example');
    expect(narratorOriginFor('https://workers.example/rumu/v1')).toBe('https://workers.example');
    expect(narratorOriginFor('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787');
  });

  it('stops the build on a value that is set but is not a usable address', () => {
    expect(() => narratorOriginFor('api.rumu.example')).toThrow(/VITE_RUMU_API/);
    expect(() => narratorOriginFor('https://*.example.org')).toThrow(/VITE_RUMU_API/);
    expect(() => narratorOriginFor('https://example.org/?token=1')).toThrow(/VITE_RUMU_API/);
  });
});
