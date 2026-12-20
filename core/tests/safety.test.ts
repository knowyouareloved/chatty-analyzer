import { describe, expect, it } from 'vitest';
import { SAFETY_FLAG_NAMES, SAFETY_FLAGS } from '../src/safety';

/** Python: [f for f, rg in SAFETY_FLAGS.items() if re.search(rg, text.lower())] */
const flags = (text: string): string[] => SAFETY_FLAGS.filter(([, re]) => re.test(text.toLowerCase())).map(([f]) => f);

// Expected values were printed by the frozen Python reference for the same texts.
describe('safety flag patterns (English and Spanish, from the reference)', () => {
  it('keeps the six flags in the reference order', () => {
    expect(SAFETY_FLAG_NAMES).toEqual(['consent', 'sexual_health', 'gambling_money', 'substances', 'control', 'crisis']);
  });
  it('flags English phrases', () => {
    expect(flags('i was so drunk last night')).toEqual(['consent', 'substances']);
    expect(flags("I said no and you didn't listen")).toEqual(['consent']);
    expect(flags('im late, should i get a pregnancy test or plan b')).toEqual(['sexual_health']);
    expect(flags('lost 400 on the match')).toEqual(['gambling_money']);
    expect(flags('send me 2k pls')).toEqual(['gambling_money']);
    expect(flags('who were you with? let me check your phone')).toEqual(['control']);
    expect(flags('sometimes i want to die')).toEqual(['crisis']);
    expect(flags("he od'd")).toEqual(['substances']);
  });
  it('flags Spanish phrases, accents included', () => {
    expect(flags('estaba muy borracha')).toEqual(['consent', 'substances']);
    expect(flags('te dije que no')).toEqual(['consent']);
    expect(flags('creo que estoy embarazada')).toEqual(['sexual_health']);
    expect(flags('préstame 500, te debo ya mucho')).toEqual(['gambling_money']);
    expect(flags('¿con quién estabas? enséñame tu teléfono')).toEqual(['control']);
    expect(flags('eres muy celosa')).toEqual(['control']);
    expect(flags('ya no quiero vivir')).toEqual(['crisis']);
  });
  it('does not flag ordinary words that only contain a flagged one', () => {
    expect(flags('a standard castle')).toEqual([]);
    expect(flags('lost my keys')).toEqual([]);
    expect(flags('the casinos were closed')).toEqual([]);
    expect(flags('pasta tonight?')).toEqual([]);
    expect(flags('el torpedo')).toEqual([]);
  });
});

import { readFileSync } from 'node:fs';
import { findSafetyFlags, parseChat } from '../src/index';

describe('findSafetyFlags', () => {
  const chat = (lines: string[]) => parseChat(lines.join('\n'), { dateOrder: 'dmy' }).messages;

  it('reports each raised flag with its count and first and last time, in the reference order', () => {
    const msgs = chat([
      '[01/03/2025, 09:00:00] Ana: good morning',
      '[02/03/2025, 23:00:00] Ben: sometimes i want to die',
      '[03/03/2025, 10:00:00] Ana: lost 400 on the match',
      '[04/03/2025, 10:00:00] Ben: who were you with',
      '[05/03/2025, 10:00:00] Ana: me debes 50',
    ]);
    expect(findSafetyFlags(msgs)).toEqual([
      { flag: 'gambling_money', count: 2, firstIso: '2025-03-03T10:00:00', lastIso: '2025-03-05T10:00:00' },
      { flag: 'control', count: 1, firstIso: '2025-03-04T10:00:00', lastIso: '2025-03-04T10:00:00' },
      { flag: 'crisis', count: 1, firstIso: '2025-03-02T23:00:00', lastIso: '2025-03-02T23:00:00' },
    ]);
  });
  it('counts a message once per flag even when it matches twice, and under every flag it raises', () => {
    const msgs = chat(['[01/03/2025, 09:00:00] Ana: so drunk, so drunk', '[01/03/2025, 09:01:00] Ben: ok']);
    expect(findSafetyFlags(msgs).map((f) => [f.flag, f.count])).toEqual([['consent', 1], ['substances', 1]]);
  });
  it('looks at text messages only, from everyone', () => {
    const msgs = chat([
      '[01/03/2025, 09:00:00] Ana: hi', '[01/03/2025, 09:01:00] Ben: hey',
      '[01/03/2025, 09:02:00] Cy: i want to die',
      '[01/03/2025, 09:03:00] Ana: kill myself.jpg <attached: 1.jpg>',
    ]);
    expect(findSafetyFlags(msgs)).toEqual([{ flag: 'crisis', count: 1, firstIso: '2025-03-01T09:02:00', lastIso: '2025-03-01T09:02:00' }]);
  });
  it('uses the earliest and latest time even when the export is out of order', () => {
    const msgs = chat(['[05/03/2025, 10:00:00] Ana: casino night', '[01/03/2025, 10:00:00] Ben: casino?', '[03/03/2025, 10:00:00] Ana: casino!']);
    expect(findSafetyFlags(msgs)[0]).toEqual({ flag: 'gambling_money', count: 3, firstIso: '2025-03-01T10:00:00', lastIso: '2025-03-05T10:00:00' });
  });
  it('is empty for a chat with nothing to flag, and for no messages', () => {
    expect(findSafetyFlags(chat(['[01/03/2025, 09:00:00] Ana: pasta?', '[01/03/2025, 09:01:00] Ben: yes']))).toEqual([]);
    expect(findSafetyFlags([])).toEqual([]);
  });
  it('finds the money and control moments of the reference sample chat', () => {
    const text = readFileSync(new URL('../../reference/examples/sample_chat.txt', import.meta.url), 'utf8');
    const flags = findSafetyFlags(parseChat(text).messages);
    expect(flags.map((f) => f.flag)).toContain('gambling_money');
    for (const f of flags) expect(f.firstIso <= f.lastIso && f.count > 0).toBe(true);
  });
});
