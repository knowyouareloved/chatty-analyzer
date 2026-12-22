import { describe, expect, it } from 'vitest';
import { buildNarrativeRequest, computeStats, findSafetyFlags, type NarrativeRequest } from '../src/index';
import { chat, sample } from './helpers/sample';

const opts = { me: 'Leo Brandt', lang: 'en', sendNames: false } as const;

describe('buildNarrativeRequest: the sample chat', () => {
  const { messages, stats } = sample();
  const request = buildNarrativeRequest(messages, stats, opts);

  it('has the fixed envelope', () => {
    expect(Object.keys(request)).toEqual(['v', 'lang', 'names', 'stats', 'excerpts']);
    expect(request).toMatchObject({ v: 1, lang: 'en', names: { you: 'You', them: 'Them' } });
  });
  it('sends "You" and "Them" unless the user chose to send the names', () => {
    expect(buildNarrativeRequest(messages, stats, { ...opts, sendNames: true }).names).toEqual({ you: 'Leo Brandt', them: 'Maya Ortiz' });
    expect(buildNarrativeRequest(messages, stats, { ...opts, me: 'Maya Ortiz', sendNames: true }).names).toEqual({ you: 'Maya Ortiz', them: 'Leo Brandt' });
  });
  it('does not carry a real name outside excerpt text when names are not sent', () => {
    const outside = JSON.stringify({ ...request, excerpts: request.excerpts.map((e) => ({ ...e, text: '' })) });
    expect(outside).not.toMatch(/Maya|Leo|Ortiz|Brandt/);
  });
  it('includes the moment around the safety flag, marked as such', () => {
    const bet = request.excerpts.find((e) => e.text === 'lost 400 on the match lol');
    expect(bet).toMatchObject({ sender: 'you', why: 'safety' });
  });
  it('gives the lines around a flagged message their own reason, never "safety"', () => {
    const flagged = (text: string): boolean => findSafetyFlags([{ ts: 0, iso: '2025-01-01T00:00:00', sender: 'x', text, kind: 'text' }]).length > 0;
    const safety = request.excerpts.filter((e) => e.why === 'safety');
    const context = request.excerpts.filter((e) => e.why === 'context');
    expect(safety.length).toBeGreaterThan(0);
    expect(context.length).toBeGreaterThan(0);
    // Only a message that raises a flag itself is called a serious topic.
    for (const e of safety) expect(flagged(e.text), e.text).toBe(true);
    for (const e of context) expect(flagged(e.text), e.text).toBe(false);
    // A context line sits within two text messages of a flagged one.
    const ids = request.excerpts.map((e) => Number(e.id.slice(1)));
    for (const e of context) {
      const at = Number(e.id.slice(1));
      const near = safety.some((f) => messages.slice(Math.min(at, Number(f.id.slice(1))), Math.max(at, Number(f.id.slice(1)))).filter((m) => m.kind === 'text').length <= 2);
      expect(near, e.text).toBe(true);
    }
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });
  it('includes long messages, pivot months and the latest messages', () => {
    const whys = new Set(request.excerpts.map((e) => e.why));
    expect(whys).toEqual(new Set(['safety', 'context', 'pivot', 'long', 'recent']));
    expect(request.excerpts.at(-1)?.iso).toBe(stats.range[1]);
    expect(request.excerpts.some((e) => e.text.startsWith('you laughed when i told you'))).toBe(true);
  });
  it('stays within the default limits and in chat order', () => {
    expect(request.excerpts.length).toBeLessThanOrEqual(60);
    expect(request.excerpts.reduce((n, e) => n + [...e.text].length, 0)).toBeLessThanOrEqual(6000);
    const isos = request.excerpts.map((e) => e.iso);
    expect([...isos].sort()).toEqual(isos);
    expect(JSON.stringify(request).length).toBeLessThan(20_000);
  });
  it('is the same every time', () => {
    expect(JSON.stringify(buildNarrativeRequest(messages, stats, opts))).toBe(JSON.stringify(request));
  });
  it('marks who wrote each excerpt from the reader\'s side', () => {
    const swapped = buildNarrativeRequest(messages, stats, { ...opts, me: 'Maya Ortiz' });
    const bet = swapped.excerpts.find((e) => e.text === 'lost 400 on the match lol');
    expect(bet?.sender).toBe('them');
  });
});

describe('buildNarrativeRequest: ids', () => {
  const { messages, stats } = sample();
  it('gives each excerpt the id of its message, unique', () => {
    const request = buildNarrativeRequest(messages, stats, opts);
    for (const e of request.excerpts) {
      expect(e.id).toMatch(/^m\d+$/);
      const m = messages[Number(e.id.slice(1))];
      expect(m?.iso).toBe(e.iso);
    }
    expect(new Set(request.excerpts.map((e) => e.id)).size).toBe(request.excerpts.length);
  });
  it('keeps the ids when the limits change', () => {
    const small = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts: 10 });
    const large = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts: 120, maxChars: 20_000 });
    const byId = new Map(large.excerpts.map((e) => [e.id, e]));
    for (const e of small.excerpts) expect(byId.get(e.id)).toMatchObject({ iso: e.iso, text: e.text });
  });
});

describe('buildNarrativeRequest: limits', () => {
  const { messages, stats } = sample();
  const size = (r: NarrativeRequest): number => r.excerpts.reduce((n, e) => n + [...e.text].length, 0);

  it.each([[0, 6000], [1, 6000], [7, 6000], [60, 0], [60, 50], [200, 300], [500, 1e9]])('maxExcerpts %d, maxChars %d', (maxExcerpts, maxChars) => {
    const r = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts, maxChars });
    expect(r.excerpts.length).toBeLessThanOrEqual(Math.min(maxExcerpts, 200));
    expect(size(r)).toBeLessThanOrEqual(Math.min(maxChars, 20_000));
  });
  it('keeps a safety moment even when only a few excerpts fit', () => {
    const r = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts: 4 });
    expect(r.excerpts.some((e) => e.why === 'safety')).toBe(true);
    expect(r.excerpts.some((e) => e.why === 'recent')).toBe(true);
  });
  it('stays under the backend body limit (128 KiB) at the hard caps, even with four-byte characters', () => {
    const lines: [string, string, string][] = [];
    for (let i = 0; i < 400; i++) lines.push([`2025-01-${String(1 + (i % 28)).padStart(2, '0')}T10:00:00`, i % 2 ? 'Ana' : 'Ben', '😀'.repeat(120)]);
    const many = chat(lines).sort((a, b) => a.ts - b.ts);
    const r = buildNarrativeRequest(many, computeStats(many, { me: 'Ben' }), { me: 'Ben', lang: 'ja', sendNames: true, maxExcerpts: 1e6, maxChars: 1e9 });
    expect(r.excerpts.length).toBe(38); // every candidate: the 8 longest and the 30 latest
    expect(new TextEncoder().encode(JSON.stringify(r)).length).toBeLessThan(128 * 1024);
  });
  it('falls back to the defaults for limits that are not numbers', () => {
    const r = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts: Number.NaN, maxChars: 'many' as unknown as number });
    expect(r.excerpts.length).toBeLessThanOrEqual(60);
    expect(r.excerpts.length).toBeGreaterThan(10);
  });
  it('cuts one very long message instead of sending it whole', () => {
    const long = 'palabra '.repeat(400);
    const messages = chat([['2025-01-01T10:00:00', 'Ana', long], ['2025-01-01T10:01:00', 'Ben', 'ok']]);
    const r = buildNarrativeRequest(messages, computeStats(messages, { me: 'Ben' }), { me: 'Ben', lang: 'es', sendNames: false });
    expect([...(r.excerpts[0]?.text ?? '')].length).toBe(400);
  });
  it('cuts a very long name', () => {
    const messages = chat([['2025-01-01T10:00:00', 'A'.repeat(500), 'hi'], ['2025-01-01T10:01:00', 'Ben', 'ok']]);
    const r = buildNarrativeRequest(messages, computeStats(messages, { me: 'Ben' }), { me: 'Ben', lang: 'en', sendNames: true });
    expect(r.names.them).toHaveLength(60);
  });
});

describe('buildNarrativeRequest: what an excerpt can be', () => {
  it('masks phone numbers, e-mail addresses and links, and leaves names in the text alone', () => {
    const messages = chat([
      ['2025-01-01T10:00:00', 'Ana', 'Ben, my new number is +34 612 345 678'],
      ['2025-01-01T10:01:00', 'Ben', 'ok Ana, mail me at ben@example.com or https://example.com/ben'],
    ]);
    const r = buildNarrativeRequest(messages, computeStats(messages, { me: 'Ben' }), { me: 'Ben', lang: 'en', sendNames: false });
    expect(r.excerpts.map((e) => e.text)).toEqual(['Ben, my new number is [phone]', 'ok Ana, mail me at [email] or [link]']);
    expect(JSON.stringify(r)).not.toMatch(/612|example\.com/);
  });
  it('only uses text messages of the two people', () => {
    const messages = [
      ...chat([['2025-01-01T10:00:00', 'Ana', 'hi'], ['2025-01-01T10:01:00', 'Ben', 'hey'], ['2025-01-01T10:02:00', 'Cleo', 'a third person']]),
      { iso: '2025-01-01T10:03:00', ts: Date.parse('2025-01-01T10:03:00Z'), sender: 'Ana', text: '<Media omitted>', kind: 'media' as const },
      { iso: '2025-01-01T10:04:00', ts: Date.parse('2025-01-01T10:04:00Z'), sender: 'Ben', text: 'Voice call, 12 min', kind: 'call' as const },
      ...chat([['2025-01-01T10:05:00', 'Ana', 'hi again'], ['2025-01-01T10:06:00', 'Ana', '   ']]),
    ];
    const r = buildNarrativeRequest(messages, computeStats(messages, { me: 'Ben' }), { me: 'Ben', lang: 'en', sendNames: false });
    expect(r.excerpts.map((e) => [e.id, e.text])).toEqual([['m0', 'hi'], ['m1', 'hey'], ['m5', 'hi again']]);
  });
  it('finds Japanese safety moments too', () => {
    const lines: [string, string, string][] = [];
    for (let i = 0; i < 40; i++) lines.push([`2025-01-${String(1 + (i % 28)).padStart(2, '0')}T10:${String(i).padStart(2, '0')}:00`, i % 2 ? 'ハル' : 'さくら', i === 20 ? 'もう消えたい' : 'おはよう']);
    const messages = chat(lines).sort((a, b) => a.ts - b.ts);
    const r = buildNarrativeRequest(messages, computeStats(messages, { me: 'ハル' }), { me: 'ハル', lang: 'ja', sendNames: false, maxExcerpts: 8 });
    expect(r.excerpts.find((e) => e.text === 'もう消えたい')?.why).toBe('safety');
    expect(r.stats.safety).toHaveProperty('crisis');
  });
});
