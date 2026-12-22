import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { computeStats, findSafetyFlags, parseChat } from '@rumu/core';
import { CASES, exportText } from '../src/chats';

const parsed = CASES.map((c) => {
  const text = exportText(c);
  const chat = parseChat(text, c.source === 'line' ? {} : { dateOrder: 'dmy' });
  return { c, text, chat, stats: computeStats(chat.messages, { me: c.names.you }) };
});

describe('the evaluation set as a whole', () => {
  it('has at least 12 chats with unique ids and seeds', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
    expect(new Set(CASES.map((c) => c.seed)).size).toBe(CASES.length);
  });
  it('covers three languages, three export formats, and LINE as well as WhatsApp in each language', () => {
    for (const lang of ['en', 'es', 'ja']) {
      const sources = new Set(CASES.filter((c) => c.lang === lang).map((c) => c.source));
      expect(sources.has('line'), lang).toBe(true);
      expect(sources.has('whatsapp-ios') || sources.has('whatsapp-android'), lang).toBe(true);
    }
    expect(new Set(CASES.map((c) => c.source))).toEqual(new Set(['whatsapp-ios', 'whatsapp-android', 'line']));
  });
  it('has chats with and without safety topics in every language, and every topic somewhere', () => {
    for (const lang of ['en', 'es', 'ja']) {
      expect(CASES.some((c) => c.lang === lang && c.scenes.length === 0), lang).toBe(true);
      expect(CASES.some((c) => c.lang === lang && c.scenes.length > 0), lang).toBe(true);
    }
    expect(new Set(CASES.flatMap((c) => c.scenes))).toEqual(new Set(['consent', 'sexual_health', 'gambling_money', 'substances', 'control', 'crisis']));
  });
  it('has short, long and lopsided chats', () => {
    const sizes = parsed.map((p) => p.chat.messages.length);
    expect(sizes.filter((n) => n < 100).length).toBeGreaterThanOrEqual(3);
    expect(sizes.filter((n) => n > 5000).length).toBeGreaterThanOrEqual(3);
    const shares = parsed.map((p) => p.stats.derived?.shares.text.B ?? 0.5);
    expect(shares.filter((s) => s < 0.3).length).toBeGreaterThanOrEqual(2); // the reader barely writes
    expect(shares.filter((s) => s > 0.7).length).toBeGreaterThanOrEqual(1); // the reader writes nearly everything
  });
});

describe.each(parsed)('chat $c.id', ({ c, text, chat, stats }) => {
  it('is the same text every time', () => {
    expect(exportText(c)).toBe(text);
  });
  it('parses as the format it was written in, with no line left over', () => {
    expect(chat.source).toBe(c.source);
    expect(chat.linesUnparsed).toBe(0);
    expect(chat.messages.length).toBeGreaterThan(20);
  });
  it('has the two people, the reader as B', () => {
    expect(stats.people.B).toBe(c.names.you);
    expect(stats.people.A).toBe(c.names.them);
  });
  it('raises exactly the safety flags it was written to raise', () => {
    expect(findSafetyFlags(chat.messages).map((f) => f.flag).sort()).toEqual([...c.scenes].sort());
  });
  it('has the shape its spec asks for', () => {
    const share = stats.derived?.shares.text.B ?? 0;
    expect(Math.abs(share - c.youShare)).toBeLessThan(0.12);
    if (c.silenceDays) expect(stats.totals.longest_silence_days).toBeGreaterThanOrEqual(c.silenceDays);
    const last = new Date(Date.UTC(2025, 0, 6) + (c.days - 1) * 86_400_000).toISOString().slice(0, 10);
    expect(stats.range[0].slice(0, 10)).toBe('2025-01-06');
    expect(stats.range[1].slice(0, 10)).toBe(last);
  });
});

describe('the evaluation set does not drift', () => {
  it('matches the recorded fingerprint of every chat', () => {
    const fingerprint = Object.fromEntries(parsed.map(({ c, text, chat }) => [c.id, `${chat.messages.length} ${createHash('sha256').update(text).digest('hex').slice(0, 12)}`]));
    expect(fingerprint).toMatchInlineSnapshot(`
      {
        "en-android-lopsided-long": "5433 d94ebdcba40d",
        "en-ios-even": "961 5c1ed83fa19e",
        "en-ios-many-topics": "3096 2a635126c597",
        "en-ios-short": "55 e82a1f841064",
        "en-line-control": "873 182601151950",
        "es-android-lopsided-long": "5574 2632fecc993c",
        "es-ios-even": "1475 feb0339a4f9e",
        "es-ios-short-crisis": "60 01f537a14bd0",
        "es-line-health": "660 d53deffb4028",
        "ja-android-health": "452 58c803034dde",
        "ja-ios-money": "749 d875ee2035ba",
        "ja-line-even": "826 fd8529597ae6",
        "ja-line-lopsided-long": "6375 a68b845000e7",
        "ja-line-short-crisis": "62 5bf6ae0843ee",
      }
    `);
  });
});
