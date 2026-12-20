import { describe, expect, it } from 'vitest';
import { NotTwoPeopleError, parseChat, participants } from '../src/index';
import { choosePeople } from '../src/people';

const chat = (senders: string[]) =>
  parseChat(senders.map((s, i) => `[09/11/2024, 20:${String(i).padStart(2, '0')}:00] ${s}: m${i}`).join('\n')).messages;

describe('participants', () => {
  it('lists everyone, most active first', () => {
    expect(participants(chat(['Ana', 'Ben', 'Ben', 'Cy', 'Ben', 'Ana']))).toEqual([
      { name: 'Ben', count: 3 }, { name: 'Ana', count: 2 }, { name: 'Cy', count: 1 },
    ]);
  });
  it('keeps equal counts in order of first message', () => {
    expect(participants(chat(['Zoe', 'Ana', 'Ana', 'Zoe'])).map((p) => p.name)).toEqual(['Zoe', 'Ana']);
  });
  it('is empty for no messages', () => {
    expect(participants([])).toEqual([]);
  });
});

describe('choosePeople (Python _who_keys and the me swap)', () => {
  const msgs = chat(['Ana', 'Ben', 'Ben', 'Cy', 'Ben', 'Ana']);
  it('takes the two most active, A first', () => {
    expect(choosePeople(msgs)).toEqual({ A: 'Ben', B: 'Ana' });
  });
  it('puts me second when me is the most active', () => {
    expect(choosePeople(msgs, 'Ben')).toEqual({ A: 'Ana', B: 'Ben' });
  });
  it('changes nothing when me is already second, is someone else, or is empty', () => {
    expect(choosePeople(msgs, 'Ana')).toEqual({ A: 'Ben', B: 'Ana' });
    expect(choosePeople(msgs, 'Cy')).toEqual({ A: 'Ben', B: 'Ana' });
    expect(choosePeople(msgs, '')).toEqual({ A: 'Ben', B: 'Ana' });
  });
  it('throws when fewer than two people wrote', () => {
    expect(() => choosePeople(chat(['Ana', 'Ana']))).toThrow(NotTwoPeopleError);
    expect(() => choosePeople([])).toThrow('two people');
  });
});
