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
