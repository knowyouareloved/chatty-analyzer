import { describe, expect, it } from 'vitest';
import { findSimilarMoments, REPLY_LIMITS, type Message } from '../src/index';
import { foldForSearch, piecesOf, rankTexts } from '../src/moments';
import { chat, sample } from './helpers/sample';

/** One exchange a day: they write, I answer, they come back five minutes later. */
const talk = (pairs: readonly (readonly [string, string])[]): Message[] => chat(pairs.flatMap(([them, you], i): [string, string, string][] => {
  const d = `2025-02-${String(i + 1).padStart(2, '0')}`;
  return [[`${d}T10:00:00`, 'Them', them], [`${d}T10:04:00`, 'Me', you], [`${d}T10:09:00`, 'Them', 'ok']];
}));
const everyday: [string, string][] = [['good morning', 'morning'], ['the bus is late again', 'as always'], ['what are you cooking', 'soup'], ['look at this cat', 'so cute'], ['i need coffee', 'same']];
const find = (m: Message[], text: string) => findSimilarMoments(m, text, { me: 'Me' });

describe('findSimilarMoments', () => {
  it('brings back the time they wrote something like it, and what the reader answered', () => {
    const m = talk([...everyday, ['how did the interview go??', 'honestly not bad'], ...everyday]);
    expect(find(m, 'how did your interview go')[0]).toEqual({ id: 'm15', iso: '2025-02-06T10:00:00', them: 'how did the interview go??', you: 'honestly not bad', backMin: 5 });
  });
  it.each([
    ['cómo te fue en la entrevista', '¿cómo te fue en la entrevista de hoy?', 'bastante bien'],
    ['面接どうだった？', '昨日の面接どうだったの', 'まあまあかな'],
    ['wyd tmrw', 'what are you doing tomorrow', 'nothing yet'],
  ])('works for %s', (query, them, you) => {
    expect(find(talk([...everyday, [them, you], ...everyday]), query)[0]).toMatchObject({ them, you });
  });
  it('gives nothing rather than something unlike', () => {
    expect(find(talk(everyday), 'my grandmother collects stamps')).toEqual([]);
    expect(find(talk(everyday), '😂')).toEqual([]);
    expect(find([], 'hi')).toEqual([]);
  });
  it('never brings back a serious moment, whichever side it is on', () => {
    for (const [them, you] of [['are you coming to the party, i was so drunk last time', 'haha no'], ['are you coming to the party', 'i said no and you kept going'], ['are you coming to the party, im 16', 'ok'], ['are you coming to the party or i want to die', 'yes']] as const) {
      expect(find(talk([...everyday, [them, you]]), 'are you coming to the party')).toEqual([]);
    }
  });
  it('leaves out what was not answered within a day, and lines already sent', () => {
    const m = chat([['2025-01-01T10:00:00', 'Them', 'are you coming to the party'], ['2025-01-05T10:00:00', 'Me', 'yes'], ['2025-01-05T10:01:00', 'Them', 'ok']]);
    expect(find(m, 'are you coming to the party')).toEqual([]);
    const n = talk([...everyday, ['are you coming to the party', 'yes']]);
    expect(findSimilarMoments(n, 'are you coming to the party', { me: 'Me', exclude: new Set([16]) })).toEqual([]);
  });
  it('gives at most three, never the same exchange twice, each inside the limits', () => {
    const m = talk([...Array.from({ length: 8 }, (_, i): [string, string] => ['are you coming tonight?', i % 2 ? 'yes' : 'no ' + 'x '.repeat(400)]), ['so are you coming then', 'maybe'], ['are you coming or not', 'soon']]);
    const found = find(m, 'are you coming');
    expect(found.length).toBeLessThanOrEqual(3);
    expect(new Set(found.map((x) => x.them + x.you)).size).toBe(found.length);
    for (const x of found) expect(Math.max([...x.them].length, [...x.you].length)).toBeLessThanOrEqual(REPLY_LIMITS.momentText);
    expect(findSimilarMoments(m, 'are you coming', { me: 'Me', max: 1 })).toHaveLength(1);
    expect(findSimilarMoments(m, 'are you coming', { me: 'Me', max: 50 }).length).toBeLessThanOrEqual(3);
  });
  it('says when they did not come back', () => {
    const m = talk(everyday).slice(0, -1);
    m.push({ ...(m[0] as Message), ts: Date.UTC(2025, 5, 1), iso: '2025-06-01T00:00:00' });
    expect(find(m, 'i really need some coffee')[0]).toMatchObject({ backMin: null });
  });
  it('works on the sample chat', () => {
    const { messages } = sample();
    const found = findSimilarMoments(messages, 'class was so long today', { me: 'Leo Brandt' });
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]!.them).toContain('class was so long');
  });
});

describe('the pieces', () => {
  it('fold what does not matter', () => {
    expect(foldForSearch('¿QUÉ hacesss?')).toBe('¿que haces?');
    expect(foldForSearch('u ok')).toBe('you ok');
    expect(foldForSearch('constructor toString')).toBe('constructor tostring');
  });
  it('are words, and pairs of characters in Japanese', () => {
    expect(piecesOf('Coffee, now?')).toEqual(['coffee', 'now']);
    expect(piecesOf('映画館')).toEqual(['映画', '画館']);
    expect(piecesOf('目')).toEqual(['目']);
    expect(piecesOf('')).toEqual([]);
  });
  it('rank a text above the others for itself', () => {
    const texts = ['the cat', 'the dog', 'a long story about the dog and the cat'];
    texts.slice(0, 2).forEach((t, i) => { const s = rankTexts(t, texts); expect(s.indexOf(Math.max(...s))).toBe(i); });
    expect(rankTexts('', texts)).toEqual([0, 0, 0]);
    expect(rankTexts('x', [])).toEqual([]);
  });
});
