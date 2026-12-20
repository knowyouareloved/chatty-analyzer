import { describe, expect, it } from 'vitest';
import { splitAtSeparator } from './split';

describe('splitAtSeparator', () => {
  it('cuts after the middle dot, keeping the dot with the count', () => {
    expect(splitAtSeparator('3 messages · 14 Jun 2025 – 2 Nov 2025')).toEqual(['3 messages · ', '14 Jun 2025 – 2 Nov 2025']);
    expect(splitAtSeparator('3 mensajes · 14 jun 2025 – 2 nov 2025')).toEqual(['3 mensajes · ', '14 jun 2025 – 2 nov 2025']);
  });
  it('cuts after the Japanese separator', () => {
    expect(splitAtSeparator('3件・2025年6月14日〜2025年11月2日')).toEqual(['3件・', '2025年6月14日〜2025年11月2日']);
  });
  it('leaves text without a separator whole', () => {
    expect(splitAtSeparator('41 messages')).toEqual(['41 messages', '']);
  });
});
