import { describe, expect, it } from 'vitest';
import { prepareReply } from '../src/index';
import { remember } from '../src/remember';
import { chat } from './helpers/sample';

const lines: [string, string, string][] = [['2025-01-01T10:00:00', 'Ana', 'hi'], ['2025-01-01T10:01:00', 'Leo', 'hey'], ['2025-01-02T10:01:00', 'Ana', 'im home']];

describe('what is known about a chat', () => {
  it('is worked out once for a list, again when the list has grown, and apart for another list', () => {
    const messages = chat(lines);
    let made = 0;
    const count = (m: typeof messages, key = 'n'): number => remember(m, key, () => ++made);
    expect([count(messages), count(messages), count(messages, 'other'), count(chat(lines)), count(messages)]).toEqual([1, 1, 2, 3, 1]);
    messages.push(...chat([['2025-01-03T10:00:00', 'Leo', 'ok']]));
    expect(count(messages)).toBe(4);
  });
  it('never hides an age that has come in since', () => {
    const messages = chat(lines);
    const stop = () => prepareReply({ messages, me: 'Leo' }, { incoming: 'how was it?', vibe: 'warm', lang: 'en' }).situation.reason;
    expect(stop()).toBeUndefined();
    messages.push(...chat([['2025-01-03T10:00:00', 'Ana', 'im 15 btw']]));
    expect(stop()).toBe('minor');
  });
  it('a caller who changes what it got does not change what is kept', () => {
    const messages = chat(Array.from({ length: 80 }, (_, i): [string, string, string] => [new Date(Date.UTC(2025, 0, 1, 0, i * 7)).toISOString().slice(0, 19), i % 2 === 0 ? 'Ana' : 'Leo', 'see you at the station']));
    const ask = () => prepareReply({ messages, me: 'Leo' }, { incoming: 'how was it?', vibe: 'warm', lang: 'en' });
    const first = ask();
    const before = JSON.stringify(first.request);
    first.request!.style!.phrases.length = 0;
    (first.request as { evidence?: unknown[] }).evidence?.pop();
    expect(JSON.stringify(ask().request)).toBe(before);
  });
});
