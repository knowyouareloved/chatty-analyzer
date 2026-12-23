import { describe, expect, it } from 'vitest';
import {
  EVIDENCE_KEYS, MODEL_STOPS, readingJsonSchema, REPLY_LIMITS as L, REPLY_PARTS, REPLY_REJECT_REASONS, replyJsonSchema, CARE_TOPICS, STOP_REASONS, STYLE_FACTS, validateReplyRequest,
  type ReplyRequest,
} from '../src/index';
import { validate } from './helpers/jsonschema';
import { answer, bare, full } from './helpers/reply';

const where = (v: unknown): string => {
  const r = validateReplyRequest(v);
  return r.ok ? 'ok' : `${r.where}${r.tooLong ? ' (too long)' : ''}`;
};
const change = (f: (r: any) => void): unknown => {
  const r = full();
  f(r);
  return r;
};

describe('validateReplyRequest', () => {
  it('accepts a full request, a bare one, and one that went through JSON', () => {
    expect(where(full())).toBe('ok');
    expect(where(bare())).toBe('ok');
    expect(where(JSON.parse(JSON.stringify(full())))).toBe('ok');
  });

  it('stays valid with any set of parts taken out', () => {
    for (let mask = 0; mask < 1 << REPLY_PARTS.length; mask++) {
      const r = full() as unknown as Record<string, unknown>;
      REPLY_PARTS.forEach((p, i) => { if (mask & (1 << i)) delete r[p]; });
      expect(where(r)).toBe('ok');
    }
  });

  it('stays valid with any entry of a list taken out, down to none', () => {
    for (const key of ['before', 'moments', 'evidence', 'avoid'] as const) {
      const r = full();
      while ((r[key] as unknown[]).length > 0) {
        (r[key] as unknown[]).pop();
        expect(where(r)).toBe('ok');
      }
    }
  });

  it.each([
    ['nothing', undefined, 'request'],
    ['a list', [], 'request'],
    ['another version', change((r) => { r.v = 2; }), 'v'],
    ['an unknown language', change((r) => { r.replyLang = 'fr'; }), 'replyLang'],
    ['an unknown vibe', change((r) => { r.vibe = 'flirty'; }), 'vibe'],
    ['no message', change((r) => { delete r.incoming; }), 'incoming'],
    ['no word on safety topics', change((r) => { delete r.care; }), 'care'],
    ['an empty message', change((r) => { r.incoming.text = '  '; }), 'incoming.text'],
    ['a message that is too long', change((r) => { r.incoming.text = 'a'.repeat(L.incoming + 1); }), 'incoming.text (too long)'],
    ['an extra key', change((r) => { r.name = 'Maya'; }), 'request'],
    ['an extra key further in', change((r) => { r.moments[0].score = 1; }), 'moments[0]'],
    ['too many moments', change((r) => { r.moments = Array.from({ length: L.moments + 1 }, (_, i) => ({ ...r.moments[0], id: `m${i}` })); }), 'moments (too long)'],
    ['one id used twice', change((r) => { r.evidence.push({ ...r.evidence[0] }); }), 'evidence[2].id'],
    ['more than there are', change((r) => { r.evidence[0].n = 61; }), 'evidence[0].n'],
    ['a comparison with nothing to compare', change((r) => { delete r.evidence[0].rest; }), 'evidence[0].rest'],
    ['an interval the wrong way round', change((r) => { r.evidence[0].low = 0.9; }), 'evidence[0].low'],
    ['an unknown claim', change((r) => { r.evidence[0].claim = 'loves-you'; }), 'evidence[0].claim'],
    ['an unknown safety topic', change((r) => { r.care = ['weather']; }), 'care[0]'],
    ['a share over one', change((r) => { r.style.emoji.share = 1.2; }), 'style.emoji.share'],
    ['not a number', change((r) => { r.them.length.median = NaN; }), 'them.length.median'],
    ['a date that is not one', change((r) => { r.before[0].iso = 'yesterday'; }), 'before[0].iso'],
  ])('refuses %s and says where', (_name, value, expected) => {
    expect(where(value)).toBe(expected);
  });

  it('refuses what a reader cannot see', () => {
    for (const t of ['a\u0000b', 'a\ud800', 'a\u202eb', 'a\u200b']) expect(where(change((r) => { r.incoming.text = t; })), JSON.stringify(t)).toBe('incoming.text');
    expect(where(change((r) => { r.before[0].text = 'x\u0007'; }))).toBe('before[0].text');
    expect(where(change((r) => { r.incoming.text = 'two\nlines 👩‍👩‍👧 ❤️'; }))).toBe('ok');
  });
  it('never repeats what was in the request', () => {
    const r = validateReplyRequest(change((x) => { x['SECRET-key'] = 'SECRET'; x.incoming.text = ''; }));
    expect(JSON.stringify(r)).not.toContain('SECRET');
  });

  it('never throws', () => {
    const hostile = new Proxy({}, { get() { throw new Error('no'); }, ownKeys() { throw new Error('no'); }, getOwnPropertyDescriptor() { throw new Error('no'); } });
    for (const v of [null, 0, '', hostile, { v: 1, lang: 'en', replyLang: 'en', vibe: 'usual', incoming: hostile }]) expect(validateReplyRequest(v).ok).toBe(false);
  });

  it('is under 32 KiB of JSON with everything at its limit in four-byte characters', () => {
    const x = (n: number): string => '𠮷'.repeat(n);
    const iso = '2025-03-03T08:02:00';
    const id = (i: number): string => `m${String(i).padStart(L.id - 1, '0')}`;
    const big: ReplyRequest = {
      ...full(),
      incoming: { text: x(L.incoming) },
      note: x(L.note),
      care: [...CARE_TOPICS],
      before: Array.from({ length: L.before }, (_, i) => ({ sender: 'them' as const, text: x(L.beforeText), id: id(i), iso })),
      moments: Array.from({ length: L.moments }, (_, i) => ({ id: id(i), iso, them: x(L.momentText), you: x(L.momentText), backMin: 1440 })),
      evidence: Array.from({ length: L.evidence }, (_, i) => ({ id: id(100 + i), claim: 'question-after-question' as const, n: 1e7, of: 1e8, low: 0.123, high: 0.456, rest: { n: 1e7, of: 1e8 }, minutes: 1440 })),
      slang: { date: '2026-12', entries: Array.from({ length: L.slang }, () => ({ term: x(L.slangText), meaning: x(L.slangText) })) },
      avoid: Array.from({ length: L.avoid }, () => x(L.avoidText)),
    };
    big.style!.phrases = Array.from({ length: L.phrases }, () => x(L.phraseText));
    big.style!.openers = Array.from({ length: L.openers }, () => x(L.phraseText));
    expect(where(big)).toBe('ok');
    expect(Buffer.byteLength(JSON.stringify(big), 'utf8')).toBeLessThan(32 * 1024);
  });
});

describe('reply schemas', () => {
  it('accept an honest answer, a stop, and a reading', () => {
    expect(validate(replyJsonSchema, answer())).toEqual([]);
    for (const stop of MODEL_STOPS) expect(validate(replyJsonSchema, { v: 1, lang: 'ja', stop, options: [] })).toEqual([]);
    expect(validate(readingJsonSchema, { v: 1, messages: [{ sender: 'unknown', text: 'hi' }] })).toEqual([]);
  });
  it('refuse an answer without a stop field, a counted stop, and a basis of no known kind', () => {
    const { stop: _stop, ...without } = answer();
    expect(validate(replyJsonSchema, without)).not.toEqual([]);
    expect(validate(replyJsonSchema, { ...answer(), stop: 'silence' })).not.toEqual([]);
    expect(validate(replyJsonSchema, { ...answer(), options: [{ text: 'a', why: 'b', basis: [{ kind: 'vibe' }] }] })).not.toEqual([]);
  });
  it('are plain JSON and use only keywords structured output supports', () => {
    const allowed = new Set(['type', 'properties', 'required', 'enum', 'anyOf', 'items', 'additionalProperties', 'description']);
    const walk = (node: unknown, inProperties: boolean): void => {
      if (Array.isArray(node)) return node.forEach((n) => walk(n, false));
      if (node === null || typeof node !== 'object') return;
      const o = node as Record<string, unknown>;
      // Structured output wants every property required and nothing extra.
      if (!inProperties && o.type === 'object') {
        expect(o.additionalProperties).toBe(false);
        expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort());
      }
      for (const [key, value] of Object.entries(o)) {
        if (!inProperties) expect(allowed.has(key), key).toBe(true);
        walk(value, key === 'properties');
      }
    };
    for (const schema of [replyJsonSchema, readingJsonSchema]) {
      expect(JSON.parse(JSON.stringify(schema))).toEqual(schema);
      walk(schema, false);
    }
  });
});

describe('the closed lists', () => {
  it('have no entry twice, and the model may only give stops the device knows', () => {
    for (const l of [EVIDENCE_KEYS, STOP_REASONS, MODEL_STOPS, STYLE_FACTS, REPLY_REJECT_REASONS, REPLY_PARTS]) expect(new Set(l).size).toBe(l.length);
    for (const s of MODEL_STOPS) expect(STOP_REASONS).toContain(s);
    expect(STOP_REASONS.filter((s) => !(MODEL_STOPS as readonly string[]).includes(s))).toEqual(['silence', 'fading']);
  });
});
