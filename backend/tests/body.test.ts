import { describe, expect, it } from 'vitest';
import { readJsonBody } from '../src/body.ts';

const json = { 'content-type': 'application/json' };
const req = (body: BodyInit | null, headers: Record<string, string> = json) =>
  new Request('https://api.example/', { method: 'POST', headers, body, duplex: 'half' } as RequestInit);
const read = (r: Request, max = 100) => readJsonBody(r, max).catch((e) => `${e.status} ${e.code}: ${e.message}`);

describe('readJsonBody', () => {
  it('reads JSON and counts bytes, not characters', async () => {
    expect(await read(req('{"a":"é"}'))).toEqual({ value: { a: 'é' }, bytes: 10 });
    expect(await read(req('[1]', { 'content-type': 'Application/JSON; charset=utf-8' }))).toMatchObject({ value: [1] });
  });

  it('joins characters that were split between two chunks', async () => {
    const bytes = new TextEncoder().encode('"日本"');
    const stream = new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(new Uint8Array([b])); c.close(); } });
    expect(await read(req(stream as never))).toMatchObject({ value: '日本' });
  });

  it('refuses other types, broken JSON, broken UTF-8 and an empty body', async () => {
    expect(await read(req('{}', { 'content-type': 'text/plain' }))).toBe('415 bad_request: Send application/json.');
    for (const body of ['{"a":', '', new Uint8Array([0x22, 0xff, 0x22])]) expect(await read(req(body))).toBe('400 bad_request: The body is not JSON.');
    expect(await read(req(null))).toBe('400 bad_request: The body is not JSON.');
  });

  it('stops at the limit even when nothing announced the size', async () => {
    let pulled = 0;
    const endless = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(60).fill(32)); } }, { highWaterMark: 0 });
    expect(await read(req(endless as never))).toBe('413 too_large: The body is larger than 100 bytes.');
    expect(pulled).toBeLessThan(4);
    expect(await read(req('"' + 'x'.repeat(98) + '"'))).toMatchObject({ bytes: 100 });
  });
});
