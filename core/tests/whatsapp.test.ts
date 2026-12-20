import { describe, expect, it } from 'vitest';
import { matchHeader } from '../src/whatsapp';

describe('matchHeader: iOS lines', () => {
  it('reads a bracketed line with seconds', () => {
    expect(matchHeader('[09/11/2024, 20:52:13] Ana: hi')).toEqual({
      source: 'whatsapp-ios', a: '09', b: '11', year: '2024', hour: '20', minute: '52', second: '13',
      ampm: undefined, sender: 'Ana', text: 'hi',
    });
  });
  it('accepts one-digit parts, two-digit years, no comma and no seconds', () => {
    const h = matchHeader('[9/1/24 8:05] Ana María: hola: qué tal');
    expect(h).toMatchObject({ a: '9', b: '1', year: '24', hour: '8', minute: '05', second: undefined, sender: 'Ana María', text: 'hola: qué tal' });
  });
  it('keeps an empty text and everything after the first ": "', () => {
    expect(matchHeader('[09/11/2024, 20:52:13] Ana: ')?.text).toBe('');
    expect(matchHeader('[09/11/2024, 20:52:13] Ana: a: b: c')?.text).toBe('a: b: c');
  });
  it('does not match ordinary text, a missing sender or a colon without a space', () => {
    expect(matchHeader('second line')).toBeNull();
    expect(matchHeader('[09/11/2024, 20:52:13] no sender here')).toBeNull();
    expect(matchHeader('[09/11/2024, 20:52:13] Ana:hi')).toBeNull();
    expect(matchHeader(' [09/11/2024, 20:52:13] Ana: hi')).toBeNull();
    expect(matchHeader('[09/11/2024,  20:52:13] Ana: hi')).toBeNull();
    expect(matchHeader('[009/11/2024, 20:52:13] Ana: hi')).toBeNull();
  });
});

describe('matchHeader: Android lines', () => {
  it('reads a dashed line without seconds', () => {
    expect(matchHeader('09/11/2024, 20:52 - Ana: hi')).toEqual({
      source: 'whatsapp-android', a: '09', b: '11', year: '2024', hour: '20', minute: '52', second: undefined,
      ampm: undefined, sender: 'Ana', text: 'hi',
    });
  });
  it('reads short dates and seconds', () => {
    expect(matchHeader('9/11/24, 8:52:07 - Ben: ok')).toMatchObject({ a: '9', b: '11', year: '24', hour: '8', second: '07', sender: 'Ben' });
  });
  it('leaves Android system lines (no "Name: ") unmatched, as Python does', () => {
    expect(matchHeader('09/11/2024, 20:52 - Messages and calls are end-to-end encrypted.')).toBeNull();
    expect(matchHeader('09/11/2024, 20:52 - Ana changed the subject')).toBeNull();
  });
  it('needs the exact " - " separator', () => {
    expect(matchHeader('09/11/2024, 20:52 – Ana: hi')).toBeNull();
    expect(matchHeader('09/11/2024, 20:52 -Ana: hi')).toBeNull();
  });
});

describe('matchHeader: AM/PM, invisible marks and odd spaces', () => {
  it('reads AM/PM in any letter case, with or without a space', () => {
    expect(matchHeader('9/11/24, 8:52 PM - Ana: hi')?.ampm).toBe('PM');
    expect(matchHeader('9/11/24, 8:52 am - Ana: hi')?.ampm).toBe('am');
    expect(matchHeader('9/11/24, 8:52pM - Ana: hi')?.ampm).toBe('pM');
    expect(matchHeader('[9/11/24, 8:52:01 PM] Ana: hi')).toMatchObject({ second: '01', ampm: 'PM' });
  });
  it('accepts the narrow no-break space newer phones put before AM/PM', () => {
    expect(matchHeader('[9/11/24, 8:52:01\u202fPM] Ana: hi')?.ampm).toBe('PM');
    expect(matchHeader('9/11/24, 8:52\u00a0a.m. - Ana: hi')).toBeNull(); // "a.m." is not accepted by Python either
  });
  it('accepts one left-to-right mark (U+200E) before the line, and only one', () => {
    expect(matchHeader('\u200e[09/11/2024, 20:52:13] Ana: \u200eimage omitted')?.text).toBe('\u200eimage omitted');
    expect(matchHeader('\u200e09/11/2024, 20:52 - Ana: hi')?.source).toBe('whatsapp-android');
    expect(matchHeader('\u200e\u200e[09/11/2024, 20:52:13] Ana: hi')).toBeNull();
  });
  it('does not treat a byte-order mark as part of the line', () => {
    expect(matchHeader('\ufeff[09/11/2024, 20:52:13] Ana: hi')).toBeNull();
  });
});

describe('matchHeader: digits of other scripts (Python \\d)', () => {
  it('reads Arabic-Indic digits, as the Python regex does', () => {
    expect(matchHeader('[٠٩/١١/٢٠٢٤, ٢٠:٥٢:١٣] Ana: hi')).toMatchObject({ source: 'whatsapp-ios', a: '٠٩', year: '٢٠٢٤', second: '١٣' });
    expect(matchHeader('٩/١١/٢٤, ٨:٥٢ - Ana: hi')).toMatchObject({ source: 'whatsapp-android', a: '٩', hour: '٨' });
  });
  it('still rejects text that only looks similar', () => {
    expect(matchHeader('٩/١١/٢٤ no time here')).toBeNull();
    expect(matchHeader('日本語のメッセージ')).toBeNull();
  });
});
