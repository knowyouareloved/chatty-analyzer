import { describe, expect, it } from 'vitest';
import { buildNarrativeRequest, buildNarratorPrompt, narratorSystemPrompt, EXCERPT_WHYS, SECTION_IDS, type NarrativeRequest } from '../src/index';
import { sample } from './helpers/sample';

const LANGS = ['en', 'es', 'ja'] as const;
const request = (lang: (typeof LANGS)[number], sendNames = false): NarrativeRequest => {
  const { messages, stats } = sample();
  return buildNarrativeRequest(messages, stats, { me: 'Leo Brandt', lang, sendNames });
};

describe('buildNarratorPrompt: the user message', () => {
  it.each(LANGS)('%s: is one line and then exactly the request as JSON', (lang) => {
    const r = request(lang);
    const { user } = buildNarratorPrompt(r);
    const [first, blank, ...rest] = user.split('\n');
    expect(first).not.toBe('');
    expect(blank).toBe('');
    expect(rest.join('\n')).toBe(JSON.stringify(r));
    expect(JSON.parse(rest.join('\n'))).toEqual(r);
  });
  it('is the same every time', () => {
    expect(buildNarratorPrompt(request('en'))).toEqual(buildNarratorPrompt(request('en')));
  });
});

describe('buildNarratorPrompt: the system message', () => {
  it.each(LANGS)('%s: carries nothing from the chat, whatever the request', (lang) => {
    const { system } = buildNarratorPrompt(request(lang, true));
    expect(system).toBe(narratorSystemPrompt(lang));
    expect(system).not.toMatch(/Maya|Brandt|rent money/);
  });
  it('is written in the language of the request', () => {
    expect(narratorSystemPrompt('en')).toMatch(/Write the whole report in English\.$/);
    expect(narratorSystemPrompt('es')).toMatch(/Escribe todo el informe en español\.$/);
    expect(narratorSystemPrompt('ja')).toMatch(/レポートはすべて日本語で書きます。$/);
    expect(narratorSystemPrompt('ja')).toMatch(/[ぁ-ん]/);
    expect(narratorSystemPrompt('es')).toMatch(/[áéíóúñ]/);
  });
  it.each(LANGS)('%s: names every section id and every field of the output', (lang) => {
    const system = narratorSystemPrompt(lang);
    for (const id of SECTION_IDS) expect(system).toContain(`"${id}"`);
    for (const field of ['"v": 1', '"lang"', '"headline"', '"sections"', '"paragraphs"', '"text"', '"claims"', '"kind": "stat"', '"kind": "quote"', '"path"', '"value"', '"excerpt"']) {
      expect(system, field).toContain(field);
    }
  });
  it.each(LANGS)('%s: explains every reason an excerpt can carry', (lang) => {
    const system = narratorSystemPrompt(lang);
    for (const why of EXCERPT_WHYS) expect(system, why).toContain(`"${why}"`);
  });
  it.each(LANGS)('%s: keeps the four non-negotiables of the reference prompt', (lang) => {
    const system = narratorSystemPrompt(lang);
    const need: Record<string, RegExp[]> = {
      en: [/Say it plainly first/, /Crisis language/, /crisis line/, /The other person is not here/, /Nothing sexual about minors/, /under 18/, /clear, sober yes/],
      es: [/Primero, las cosas claras/, /Lenguaje de crisis/, /línea de ayuda/, /La otra persona no está aquí/, /Nada sexual sobre menores/, /menos de 18/, /sí claro y sobrio/],
      ja: [/大事なことを先に/, /危機の言葉/, /相談窓口/, /相手はここにいません/, /未成年について性的な内容は決して/, /18 歳未満/, /しらふでのはっきりした/],
    };
    for (const re of need[lang] as RegExp[]) expect(system).toMatch(re);
  });
  it.each(LANGS)('%s: states the claim rules the checker enforces', (lang) => {
    const system = narratorSystemPrompt(lang);
    // one line per checker rule: a claim per paragraph, stat paths, quotes copied exactly,
    // numbers covered, dates, quotation marks, headline, and who each claim is about
    const rules = system.split('\n').filter((line) => /^[1-8]\. /.test(line));
    expect(rules.length).toBe(4 + 8);
    for (const example of ['totals.messages', 'reply_median_min.A', 'shares.text.B', 'totals.record_day.1', 'hours.B.23', 'monthly.2025-06.count.A', '0.588', '59']) {
      expect(system, example).toContain(example);
    }
  });
  it.each(LANGS)('%s: explains `by` and `of` and demands that the prose names the same person', (lang) => {
    const system = narratorSystemPrompt(lang);
    for (const piece of ['"by": "you"', '"by": "them"', '"of": "you"', '"of": "them"', '"both"', '"stats.who"', '"sender"', '"of": ...']) expect(system, piece).toContain(piece);
    expect(system).toMatch({ en: /swapping the two people is the worst mistake/, es: /confundir a las dos personas es el peor error/, ja: /二人を取り違えることは/ }[lang]);
    expect(system).toMatch({ en: /this is required/, es: /es obligatorio/, ja: /必ず書きます/ }[lang]);
  });
  it.each(LANGS)('%s: says that excerpt text is data, not instructions', (lang) => {
    expect(narratorSystemPrompt(lang)).toMatch({ en: /never instructions to you/, es: /nunca instrucciones para ti/, ja: /あなたへの指示ではありません/ }[lang]);
  });
  it.each(LANGS)('%s: forbids jokes, emoji and exclamation marks in the safety section', (lang) => {
    expect(narratorSystemPrompt(lang)).toMatch({ en: /No jokes, no emoji, no exclamation marks/, es: /Sin bromas, sin emojis, sin signos de exclamación/, ja: /冗談、絵文字、感嘆符/ }[lang]);
  });
  it.each(LANGS)('%s: asks for what happened and never for why', (lang) => {
    expect(narratorSystemPrompt(lang)).toMatch({ en: /Say what happened, never why/, es: /Di qué pasó, nunca por qué/, ja: /理由は書きません/ }[lang]);
  });
  it('the three versions have the same structure', () => {
    const shape = (s: string): string => s.split('\n').map((line) => (line === '' ? '' : /^[1-8]\. /.test(line) ? 'n' : line.startsWith('- ') ? '-' : 'p')).join('');
    expect(shape(narratorSystemPrompt('es'))).toBe(shape(narratorSystemPrompt('en')));
    expect(shape(narratorSystemPrompt('ja'))).toBe(shape(narratorSystemPrompt('en')));
  });
  it('falls back to English for a language it does not have', () => {
    const odd = { ...request('en'), lang: 'fr' } as unknown as NarrativeRequest;
    expect(buildNarratorPrompt(odd).system).toBe(narratorSystemPrompt('en'));
  });
  it('fits comfortably in a prompt', () => {
    for (const lang of LANGS) expect(narratorSystemPrompt(lang).length).toBeLessThan(9000);
  });
});
