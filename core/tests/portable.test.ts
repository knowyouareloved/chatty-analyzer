import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as core from '../src/index';

// The core must run unchanged in Node, in a browser tab and in a Web Worker, so its source
// may not reach for anything that exists in only one of them.
const srcDir = new URL('../src/', import.meta.url);
const sources = readdirSync(srcDir).filter((f) => f.endsWith('.ts')).map((f) => [f, readFileSync(new URL(f, srcDir), 'utf8')] as const);

describe('the core is portable (Node, browser, Web Worker)', () => {
  it('imports only its own files and fflate', () => {
    for (const [file, text] of sources) {
      for (const m of text.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+'([^']+)'/gm)) {
        expect([file, m[1], m[1] === 'fflate' || (m[1] as string).startsWith('./')]).toEqual([file, m[1], true]);
      }
    }
  });
  it('uses no DOM, no Node globals, no network and no storage', () => {
    const banned = /\b(?:document|window|navigator|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|process|require|Buffer|__dirname|importScripts)\b\s*[.([]/;
    for (const [file, text] of sources) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect([file, banned.exec(code)?.[0] ?? null]).toEqual([file, null]);
    }
  });
  it('exports the API of the section-1 contract', () => {
    for (const name of ['parseChat', 'readExport', 'participants', 'computeStats', 'buildExcerpts', 'findSafetyFlags'] as const) {
      expect(typeof core[name]).toBe('function');
    }
  });
});
