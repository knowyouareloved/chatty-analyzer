import { describe, expect, it } from 'vitest';
import { buildNarrativeRequest, buildNarratorPrompt, narratorSystemPrompt, SECTION_IDS, type NarrativeRequest } from '../src/index';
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

