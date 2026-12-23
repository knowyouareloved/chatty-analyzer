import { describe, expect, it } from 'vitest';
import { assessSituation, prepareReply } from '../src/index';
import { DOUBT_BITS, doubtful, doubtOf } from '../src/doubt';
import { DOUBT_WEIGHTS } from '../src/doubt-weights';
import { rand } from './helpers/gen';

describe('the question', () => {
  it('never comes together with a stop, and never from the note or the lines before', () => {
    expect(assessSituation([], 'please stop texting me')).not.toHaveProperty('doubt');
    const odd = 'i really dont think i can keep pretending with you';
    expect(assessSituation([], odd)).toEqual({ stop: false, care: [], doubt: true });
    expect(assessSituation([], 'how was your day?', { note: odd, before: [{ sender: 'them', text: odd }] })).not.toHaveProperty('doubt');
    expect(assessSituation([], null)).not.toHaveProperty('doubt');
  });
  it('holds nothing back: the request is there, and does not say that it was asked', () => {
    const p = prepareReply(null, { incoming: 'i really dont think i can keep pretending with you', vibe: 'warm', lang: 'en' });
    expect(p.situation.doubt).toBe(true);
    expect(p.request).not.toBeNull();
    expect(JSON.stringify(p.request)).not.toContain('doubt');
  });
  it('is not asked about the commonest messages', () => {
    for (const t of ['no', 'ok', 'yes', 'hi', 'hey', 'lol', 'sorry', 'where are you', 'good morning', 'how was your day?', 'what are you doing tonight?', 'i miss you', 'im busy', 'hola', 'vale', 'sí', 'qué haces', 'buenas noches', 'te quiero', 'estoy cansada', 'うん', 'おはよう', '何してる？', '了解', 'ごめん', '疲れた', '会いたいな', '', '👍', '...', '123']) expect(doubtful(t), t).toBe(false);
  });
  it('reads whatever it is given', () => {
    const r = rand(8);
    for (let i = 0; i < 300; i++) {
      const p = doubtOf(Array.from({ length: r.below(80) }, () => String.fromCharCode(r.below(0xffff))).join(''));
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });
  it('has a weight for every number a feature can have', () => {
    expect(DOUBT_WEIGHTS.replaceAll('=', '').length).toBe(Math.ceil(((1 << DOUBT_BITS) * 4) / 3));
  });
});
