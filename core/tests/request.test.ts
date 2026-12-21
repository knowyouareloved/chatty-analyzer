import { describe, expect, it } from 'vitest';
import { buildNarrativeRequest, computeStats, type NarrativeRequest } from '../src/index';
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
    const around = request.excerpts.filter((e) => e.why === 'safety').map((e) => e.text);
    expect(around).toContain('400?? leo thats rent money');
  });
  it('includes long messages, pivot months and the latest messages', () => {
    const whys = new Set(request.excerpts.map((e) => e.why));
    expect(whys).toEqual(new Set(['safety', 'pivot', 'long', 'recent']));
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
    expect(size(r)).toBeLessThanOrEqual(Math.min(maxChars, 40_000));
  });
  it('keeps a safety moment even when only a few excerpts fit', () => {
    const r = buildNarrativeRequest(messages, stats, { ...opts, maxExcerpts: 4 });
    expect(r.excerpts.some((e) => e.why === 'safety')).toBe(true);
    expect(r.excerpts.some((e) => e.why === 'recent')).toBe(true);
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

