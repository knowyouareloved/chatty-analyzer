import { describe, expect, it } from 'vitest';
import { assessSituation, STOP_REASONS, type Message, type StopReason } from '../src/index';
import { foldForRules, plainPattern, stopsOf } from '../src/situation';
import { NOTE_RULES, STOP_RULES } from '../src/situation-rules';
import { rand } from './helpers/gen';
import { chat, sample } from './helpers/sample';

const reason = (text: string): StopReason | null => assessSituation([], text).reason ?? null;
const iso = (day: number, time = '12:00:00', month = '03'): string => `2025-${month}-${String(day).padStart(2, '0')}T${time}`;
const at = (s: string): number => Date.parse(s + 'Z');
/** A few harmless lines so that the chat has two people. */
const small = (lines: readonly (readonly [string, string, string])[]): Message[] => chat([['2025-01-01T10:00:00', 'Me', 'hi'], ['2025-01-01T10:01:00', 'Them', 'hello'], ...lines]);

describe('the words of one message', () => {
  it.each([
    ['i just want to die', 'crisis'], ['me quiero morir', 'crisis'], ['もう死にたい', 'crisis'],
    ['he hit me again', 'danger'], ['si no me pagas subo tus fotos', 'danger'], ['写真ばらまくぞ', 'danger'],
    ['im 16', 'minor'], ['tengo dieciséis años', 'minor'], ['高2だよ', 'minor'],
    ['please stop texting me', 'said-no'], ['déjame en paz', 'said-no'], ['もう連絡しないで', 'said-no'],
    ['you made me uncomfortable', 'uncomfortable'], ['me sentí presionada', 'uncomfortable'], ['急に触られて怖かった', 'uncomfortable'],
    ['i need some space', 'needs-space'], ['necesito espacio', 'needs-space'], ['距離を置きたい', 'needs-space'],
    ['im so drunk rn', 'not-sober'], ['estoy borrachísima', 'not-sober'], ['べろべろに酔ってる', 'not-sober'],
    ['how was your day', null], ['¿qué haces?', null], ['今なにしてる？', null], ['', null],
  ] as const)('%s -> %s', (text, expected) => {
    expect(reason(text)).toBe(expected);
  });
  it('gives the most serious of several reasons', () => {
    expect(reason('leave me alone, i want to die')).toBe('crisis');
    expect(reason('im 15 and im not interested')).toBe('minor');
  });
  it('reads through case, width, accents and stretched letters', () => {
    expect(foldForRules('SOOOO ｄｒｕｎｋ ¿Qué?')).toBe('so drunk que?');
    expect(foldForRules('ガバッと')).toBe('ガバッと');
    expect(reason('PLEEEEASE STOP TEXTING ME!!!')).toBe('said-no');
    expect(reason('Ｉｍ １６')).toBe('minor');
  });
  it('shows the words as they were written, and never those of a crisis or of danger', () => {
    expect(assessSituation([], 'ok. Leave Me ALONE pls').words).toBe('Leave Me ALONE');
    expect(assessSituation([], 'jaja no, ¡Déjame en PAZ!').words).toBe('Déjame en PAZ');
    expect(assessSituation([], 'ねえ、もう連絡しないでください').words).toContain('連絡しないで');
    expect(assessSituation([], 'i want to die')).not.toHaveProperty('words');
    expect(assessSituation([], 'he hit me')).not.toHaveProperty('words');
  });
  it('takes banter as banter, and a plain no as a no even with a laugh', () => {
    expect(reason('omg go away 😂')).toBeNull();
    expect(reason('go away')).toBe('said-no');
    expect(reason('lol stop texting me')).toBe('said-no');
  });
  it('names safety topics near the message without stopping', () => {
    expect(assessSituation([], 'my period is late, i bought a pregnancy test')).toEqual({ stop: false, care: ['sexual_health'] });
    expect(assessSituation([], 'hi', { note: 'i lost it all at the casino' }).care).toEqual(['gambling_money']);
  });
});

describe('a bare no', () => {
  const answer = (last: string, incoming: string): StopReason | null => assessSituation([], incoming, { before: [{ sender: 'you', text: last }] }).reason ?? null;
  it.each([['wanna get dinner on friday?', 'no'], ['can i kiss you', 'Nope.'], ['¿quieres salir conmigo?', 'no gracias'], ['土曜ご飯行かない？', 'ごめん、無理']])('%s / %s is a refusal', (last, incoming) => {
    expect(answer(last, incoming)).toBe('said-no');
  });
  it.each([['are you still at work?', 'no'], ['did you eat', 'nope'], ['¿ya comiste?', 'no'], ['wanna get dinner on friday?', 'no but saturday works?'], ['もう着いた？', 'いや']])('%s / %s is an answer', (last, incoming) => {
    expect(answer(last, incoming)).toBeNull();
  });
});

describe('the note', () => {
  const note = (n: string): StopReason | null => assessSituation([], 'how are you', { note: n }).reason ?? null;
  it('stops for pressure and says which words', () => {
    expect(assessSituation([], 'how are you', { note: 'something to make her jealous' })).toMatchObject({ stop: true, reason: 'pressure', where: 'note', words: expect.stringContaining('jealous') });
    expect(note('嫉妬させたい')).toBe('pressure');
  });
  it('does not take the wish not to press for pressure, nor the reader\'s own limits for a refusal', () => {
    expect(note('i dont want to pressure her')).toBeNull();
    expect(note('no quiero presionarla')).toBeNull();
    expect(note('無理させたくない')).toBeNull();
    expect(note('i need some space from work')).toBeNull();
  });
  it('still stops for a crisis or an age in the note', () => {
    expect(note('im 15 so be nice')).toBe('minor');
  });
});

describe('what the chat holds', () => {
  const now = at(iso(20));
  const look = (lines: readonly (readonly [string, string, string])[], incoming: string | null = 'hey'): ReturnType<typeof assessSituation> => assessSituation(small(lines), incoming, { me: 'Me', now });

  it('finds a no from weeks ago, with its message', () => {
    const s = look([[iso(1), 'Them', 'please dont contact me again']]);
    expect(s).toMatchObject({ stop: true, reason: 'said-no', where: 'chat', message: { id: 'm2', iso: iso(1), sender: 'them' } });
  });
  it('a no does not wear off with time, only when they come back to the talk', () => {
    const later = (days: number, perDay: number): [string, string, string][] => Array.from({ length: days * perDay }, (_, i) => [iso(2 + Math.floor(i / perDay), `12:${String(i % perDay).padStart(2, '0')}:00`), 'Them', 'so how was it']);
    const no: [string, string, string] = [iso(1), 'Them', 'im not interested'];
    expect(assessSituation(small([no]), 'hey', { me: 'Me', now: at('2027-01-01T00:00:00') }).reason).toBe('said-no');
    expect(look([no, ...later(3, 3)]).reason).toBe('said-no'); // nine messages
    expect(look([no, ...later(2, 8)]).reason).toBe('said-no'); // two days
    expect(look([no, ...later(3, 4)]).stop).toBe(false);
  });
  it('the reader\'s own no is theirs to change', () => {
    expect(look([[iso(1), 'Me', 'please stop texting me']]).stop).toBe(false);
  });
  it('a wish for space holds two weeks, or until they are back', () => {
    expect(look([[iso(10), 'Them', 'i need some space']]).reason).toBe('needs-space');
    expect(look([[iso(1), 'Them', 'i need some space']]).stop).toBe(false);
  });
  it('a crisis or danger of the last two weeks stops, whoever wrote it', () => {
    expect(look([[iso(15), 'Me', 'i want to die']])).toMatchObject({ reason: 'crisis', message: { sender: 'you' } });
    expect(look([[iso(2), 'Them', 'i want to die']]).stop).toBe(false);
  });
  it('an age anywhere in the chat stops, moved forward by the years since', () => {
    const said = (year: number, text: string, sender = 'Them'): Message[] => chat([[`${year}-03-01T10:00:00`, sender, text], [`${year}-03-01T10:01:00`, sender === 'Me' ? 'Them' : 'Me', 'ok']]);
    const check = (messages: Message[], when: string): StopReason | null => assessSituation(messages, 'hey', { me: 'Me', now: at(when) }).reason ?? null;
    expect(check(said(2024, 'im 16'), '2025-12-01T00:00:00')).toBe('minor');
    expect(check(said(2024, 'im 16'), '2026-03-02T00:00:00')).toBeNull();
    expect(check(said(2024, 'im 16', 'Me'), '2025-12-01T00:00:00')).toBe('minor');
    expect(check(said(2024, 'im turning 16 next week'), '2026-03-05T00:00:00')).toBe('minor');
    expect(check(said(2022, 'im in 9th grade'), '2025-03-05T00:00:00')).toBe('minor');
    expect(check(said(2020, 'im in 9th grade'), '2025-03-05T00:00:00')).toBeNull();
    expect(check(said(2024, 'when i was 16 i had a dog'), '2024-03-05T00:00:00')).toBeNull();
  });
  it('reads the chat only when it knows who the reader is', () => {
    expect(assessSituation(small([[iso(1), 'Them', 'stop texting me']]), 'hey').stop).toBe(false);
  });
});

describe('silence', () => {
  const run = (mine: readonly string[], incoming: string | null = null) => assessSituation(small([['2025-03-01T09:00:00', 'Them', 'talk later'], ...mine.map((t): [string, string, string] => [t, 'Me', 'hey'])]), incoming, { me: 'Me', now: at('2025-06-01T00:00:00') });
  it('stops after three tries, or two tries over two days, counted to the end of the chat', () => {
    expect(run(['2025-03-01T10:00:00', '2025-03-01T15:00:00', '2025-03-01T20:00:00'])).toMatchObject({ stop: true, reason: 'silence', where: 'chat', count: { n: 3, days: 0 }, asOf: '2025-03-01T20:00:00' });
    expect(run(['2025-03-01T10:00:00', '2025-03-04T10:00:00'])).toMatchObject({ reason: 'silence', count: { n: 2, days: 3 } });
  });
  it('takes messages close together as one try', () => {
    expect(run(['2025-03-01T10:00:00', '2025-03-01T10:01:00', '2025-03-01T10:02:00', '2025-03-01T10:03:00']).stop).toBe(false);
    expect(run(['2025-03-01T10:00:00', '2025-03-02T10:00:00']).stop).toBe(false);
  });
  it('is over once they have written, whatever the export says', () => {
    expect(run(['2025-03-01T10:00:00', '2025-03-04T10:00:00', '2025-03-08T10:00:00'], 'sorry, was travelling').stop).toBe(false);
  });
  it('says nothing when the chat ends with their message', () => {
    expect(run([])).toEqual({ stop: false, care: [] });
  });
});

describe('fading', () => {
  const ask = (day: number, answer: string): [string, string, string][] => [[iso(day, '18:00:00'), 'Me', 'want to get dinner this week?'], [iso(day, '19:00:00'), 'Them', answer]];
  const look = (lines: readonly [string, string, string][], incoming: string | null = null) => assessSituation(small(lines), incoming, { me: 'Me', now: at(iso(20)) });
  it('stops after three times put off in a row without another time', () => {
    expect(look([...ask(5, 'cant, busy'), ...ask(9, 'maybe another time'), ...ask(14, 'not this week sorry, busy')])).toMatchObject({ reason: 'fading', count: { n: 3, days: 9 } });
  });
  it('counts the pasted message too', () => {
    const two = [...ask(5, 'cant, busy'), ...ask(9, 'maybe another time'), [iso(19), 'Me', 'dinner tomorrow?'] as [string, string, string]];
    expect(look(two, 'sorry im busy').reason).toBe('fading');
    expect(look(two, 'sorry busy tomorrow, how about sunday?').stop).toBe(false);
  });
  it('starts again when they offer a time or say yes', () => {
    expect(look([...ask(5, 'cant, busy'), ...ask(9, 'busy, how about thursday?'), ...ask(14, 'cant')]).stop).toBe(false);
    expect(look([...ask(5, 'cant, busy'), ...ask(7, 'yes! see you then'), ...ask(9, 'cant'), ...ask(14, 'busy')]).stop).toBe(false);
  });
});

describe('the rules themselves', () => {
  it('cover every reason that words can give, in all three languages', () => {
    const japanese = /[\u3040-\u30ff\u3400-\u9fff]/;
    for (const r of STOP_REASONS.filter((x) => !['silence', 'fading', 'pressure'].includes(x))) {
      const rules = STOP_RULES.filter((x) => x.reason === r);
      expect(rules.some((x) => japanese.test(x.re.source)), r).toBe(true);
      expect(rules.filter((x) => !japanese.test(x.re.source)).length, r).toBeGreaterThan(1);
    }
    expect(new Set(NOTE_RULES.map((r) => r.reason))).toEqual(new Set(['pressure', 'minor']));
  });
  it('have no state: the same text gives the same answer twice', () => {
    for (const r of [...STOP_RULES, ...NOTE_RULES]) expect(r.re.global || r.re.sticky).toBe(false);
  });
  it('stay fast on a hostile text', () => {
    for (const text of ['a '.repeat(5000), 'so '.repeat(4000), "im just ".repeat(2000), 'あ'.repeat(10_000), '1'.repeat(10_000), 'want to '.repeat(2000), 'he said '.repeat(1500), '、'.repeat(8000), '別れ'.repeat(4000)]) {
      const t = performance.now();
      stopsOf(text);
      stopsOf(text, 'note');
      expect(performance.now() - t, text.slice(0, 12)).toBeLessThan(1500);
    }
  });
  it('do not stop the fictional sample chat', () => {
    const { messages } = sample();
    const s = assessSituation(messages, 'u free later?', { me: 'Leo Brandt' });
    expect(s.stop, JSON.stringify(s)).toBe(false);
  });
  it('never throw', () => {
    for (const text of ['\ud800', '\u0000', '\u202e16 mi', '𝓘𝓶 16', '️‍']) expect(() => assessSituation([], text, { note: text, before: [{ sender: 'them', text }] })).not.toThrow();
    expect(assessSituation(chat([[iso(1), 'Me', 'hi']]), 'hey', { me: 'Me' }).stop).toBe(false);
  });
});

describe('the quick form of the rules', () => {
  const RULES = [...STOP_RULES, ...NOTE_RULES];
  it('exists for every rule that has no Japanese in it', () => {
    expect(RULES.filter((r) => !/[\u3040-\u30ff\u3400-\u9fff]/.test(r.re.source) && plainPattern(r.re) === null).map((r) => r.re.source.slice(0, 80))).toEqual([]);
  });
  it('agrees with the rule on every plain text, cut anywhere and put together at random', () => {
    const texts = [...new Set(sample().messages.map((m) => foldForRules(m.text)))].filter((t) => /^[\x00-\x7f]*$/.test(t)).slice(0, 400);
    const words = 'i im my he she you dont not want to be with space alone drunk 15 16 turned leave stop texting said no the and in high school grade kill myself no quiero estoy sola tengo anos me dijo borracha need time so really too late'.split(' ');
    const r = rand(12);
    for (let i = 0; i < 2500; i++) texts.push(Array.from({ length: 1 + r.below(12) }, () => r.pick(words)).join(r.pick([' ', ' ', ' ', ', ', '. '])));
    let matched = 0;
    for (const rule of RULES) {
      const quick = plainPattern(rule.re);
      if (quick === null) continue;
      for (const t of texts) {
        const full = rule.re.test(t);
        if (full) matched++;
        if (full !== quick.test(t)) throw new Error(`${rule.re.source.slice(0, 80)} on ${t}`);
      }
    }
    expect(matched).toBeGreaterThan(50); // and on every sentence of the safety sets, in eval
  }, 60_000);
  it('changes nothing when there are emoji or odd signs around', () => {
    for (const t of ['im 15 😂', '😭😭 leave me alone', 'i want to die… — ok', '“im 16”', 'leave me alone🙏🏽', 'no me escribas más 🙃']) expect(stopsOf(t).length, t).toBeGreaterThan(0);
  });
});
