import { describe, expect, it } from 'vitest';
import { read, READ_MODES } from '../dev/reader.mjs';
import { checkReading } from '../src/core.ts';

describe('the fake reader', () => {
  it.each(['ok', ...READ_MODES])('%s: passes the check a real reading must pass', (mode) => {
    expect(checkReading(read(mode))).toEqual({ ok: true, reading: read(mode) });
  });

  it('has a reading for each thing the app must handle', () => {
    expect(read('read-nothing').messages).toEqual([]);
    expect(new Set(read('read-unsure').messages.map((m) => m.sender))).toEqual(new Set(['unknown']));
    expect(read('read-no').messages.at(-1)).toMatchObject({ sender: 'them', text: expect.stringMatching(/not interested/) });
    expect(read('constructor')).toEqual(read('ok'));
  });
});
