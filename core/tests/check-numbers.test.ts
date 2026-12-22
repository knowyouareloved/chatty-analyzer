import { describe, expect, it } from 'vitest';
import { ASK, BET, quote, stat, verdict, withLang } from './helpers/narr';

const total = [stat('totals.messages', 11739)];
const deep = [stat('lexicon.not that deep.B', 63)];
const share = [stat('shares.text.A', 0.588)];

describe('checker: every number in the text needs a claim', () => {
  it('accepts a claimed number however the language writes it', () => {
    for (const text of ['11739 messages.', '11,739 messages.', '11.739 mensajes.', '11 739 messages.', '11\u202f739 messages.', "11'739 messages.", '１１，７３９件。', '1万1739件。']) {
      expect(verdict(text, total), text).toBeUndefined();
    }
  });
  it('accepts the compact form the app shows', () => {
    expect(verdict('About 11.7k messages.', total)).toBeUndefined();
    expect(verdict('約1.2万件。', total)).toBeUndefined();
    expect(verdict('About 11.8k messages.', total)).toBe('unclaimed-number');
    expect(verdict('About 12k messages.', total)).toBe('unclaimed-number');
  });
  it.each([
    ['a number with no claim behind it', 'You sent 11,739 messages over 411 days.'],
    ['a claimed number changed by one', 'You sent 11,740 messages.'],
    ['a claimed number rounded', 'You sent about 12,000 messages.'],
    ['arithmetic the model did itself', 'That is 28 messages a day out of 11,739.'],
    ['a ratio', 'They wrote 2x as much; 11,739 in all.'],
    ['a number glued to a word', 'See m9424: 11,739 messages.'],
    ['an ordinal in digits', 'It was the 3rd time; 11,739 messages.'],
    ['a superscript', 'You texted them 11,739 times².'],
    ['a circled digit', '① 11,739 messages.'],
  ])('refuses %s', (_name, text) => {
    expect(verdict(text, total)).toBe('unclaimed-number');
  });
  it('checks numbers in a closing paragraph too, which has no claims to back them', () => {
    expect(verdict('Keep going.', [], 'closing')).toBeUndefined();
    expect(verdict('Text them 3 times a day.', [], 'closing')).toBe('unclaimed-number');
    expect(verdict('Keep going, the two of you.', [], 'closing')).toBeUndefined();
  });
  it('a claim in another paragraph does not back this one', () => {
    expect(verdict('You said it 63 times.', total)).toBe('unclaimed-number');
  });
});

