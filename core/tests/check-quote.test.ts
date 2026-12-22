import { describe, expect, it } from 'vitest';
import { foldQuote, type NarrativeRequest } from '../src/index';
import { ASK, BET, RENT, quote, sampleRequest, stat, verdict } from './helpers/narr';

describe('checker: a quote claim must be words from that excerpt', () => {
  it('accepts words copied from the excerpt', () => {
    expect(verdict('You told them about the bet.', [quote(BET, 'lost 400 on the match lol')])).toBeUndefined();
    expect(verdict('They asked for the rent first.', [quote(ASK, 'send me the rent part before you bet')])).toBeUndefined();
  });
  it('folds case, whitespace and character width', () => {
    for (const text of ['LOST 400 ON THE MATCH LOL', '  lost   400 on\tthe match\nlol ', 'ｌｏｓｔ ４００ on the match lol', 'lost\u00a0400 on the match lol']) {
      expect(verdict('You told them.', [quote(BET, text)]), JSON.stringify(text)).toBeUndefined();
    }
  });
  it('folds the style of apostrophes and quotation marks, nothing else', () => {
    const request: NarrativeRequest = { ...sampleRequest(), excerpts: [{ id: 'm1', iso: '2025-01-01T10:00:00', sender: 'them', why: 'long', text: 'i\'m not "mad", i just don\'t get it...' }] };
    expect(verdict('x', [quote('m1', 'i’m not “mad”, i just don’t get it')], 'summary', request)).toBeUndefined();
    expect(verdict('x', [quote('m1', 'i just don‘t get it…')], 'summary', request)).toBeUndefined();
  });
  it.each([
    ['a question mark removed', RENT, '400? leo thats rent money'],
    ['an apostrophe added (a correction)', RENT, "400?? leo that's rent money"],
    ['a comma added', RENT, '400?? leo, thats rent money'],
    ['a full stop added at the end', BET, 'lost 400 on the match lol.'],
    ['a word changed', BET, 'lost 500 on the match lol'],
    ['a word dropped from the middle', BET, 'lost 400 on match lol'],
    ['two parts joined with an ellipsis', ASK, 'can you send me the rent part... im serious'],
    ['words that were never said', BET, 'i have a gambling problem'],
    ['a translation', BET, 'perdí 400 en el partido'],
    ['a hyphen for a space', BET, 'lost-400-on-the-match-lol'],
  ])('refuses %s', (_name, id, text) => {
    expect(verdict('Something about it.', [quote(id, text)])).toBe('quote-not-found');
  });
  it('refuses real words attributed to a different excerpt', () => {
    expect(verdict('They said it.', [quote(RENT, 'lost 400 on the match lol')])).toBe('quote-not-found');
  });
  it.each(['m0', 'm999999', '', 'BET', '__proto__', 'constructor', 'm9424 '])('refuses an excerpt id that was not sent: "%s"', (id) => {
    expect(verdict('Something.', [quote(id, 'lost 400 on the match lol')])).toBe('quote-not-found');
  });
  it('refuses a quote too short to mean anything, unless it is the whole message', () => {
    expect(verdict('x', [quote(BET, 'lost')])).toBe('quote-not-found');
    expect(verdict('x', [quote(BET, 'the')])).toBe('quote-not-found');
    expect(verdict('x', [quote(BET, '')])).toBe('quote-not-found');
    expect(verdict('x', [quote(BET, '   ')])).toBe('quote-not-found');
    expect(verdict('x', [quote(BET, 'lost 400')])).toBeUndefined(); // eight characters
    const short: NarrativeRequest = { ...sampleRequest(), excerpts: [{ id: 'm1', iso: '2025-01-01T10:00:00', sender: 'you', why: 'recent', text: 'relax' }] };
    expect(verdict('x', [quote('m1', 'relax')], 'summary', short)).toBeUndefined();
    expect(verdict('x', [quote('m1', 'rela')], 'summary', short)).toBe('quote-not-found');
  });
  it('lets a Japanese quote be four characters', () => {
    const ja: NarrativeRequest = { ...sampleRequest(), lang: 'ja', excerpts: [{ id: 'm1', iso: '2025-01-01T10:00:00', sender: 'them', why: 'safety', text: 'ごめん、もう消えたい。。' }] };
    expect(verdict('相手はこう書きました。', [quote('m1', '消えたい')], 'summary', ja)).toBeUndefined();
    expect(verdict('相手はこう書きました。', [quote('m1', '消え')], 'summary', ja)).toBe('quote-not-found');
    expect(verdict('相手はこう書きました。', [quote('m1', '消えたいです')], 'summary', ja)).toBe('quote-not-found');
  });
  it('checks the masked text, since that is what was sent', () => {
    const masked: NarrativeRequest = { ...sampleRequest(), excerpts: [{ id: 'm1', iso: '2025-01-01T10:00:00', sender: 'them', why: 'recent', text: 'call me on [phone] tonight' }] };
    expect(verdict('x', [quote('m1', 'call me on [phone] tonight')], 'summary', masked)).toBeUndefined();
    expect(verdict('x', [quote('m1', 'call me on 612 345 678 tonight')], 'summary', masked)).toBe('quote-not-found');
  });
});

