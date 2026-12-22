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

