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
