import { describe, expect, it } from 'vitest';
import { CASES } from '../src/chats';
import { fakeAnswer, honestNarrative } from '../src/fake';
import { requestFor } from '../src/requests';
import { detectLanguage, proseSpeaker, scoreAnswer } from '../src/score';

const byId = (id: string) => requestFor(CASES.find((c) => c.id === id)!);

describe('detectLanguage', () => {
  it.each([
    ['You wrote most of the texts and they started most of the conversations.', 'en'],
    ['Escribiste la mayoría de los mensajes y la otra persona empezó casi todas las conversaciones.', 'es'],
    ['テキストの多くはあなたが書きました。', 'ja'],
    ['相手は "ok lol" と書きました。それは大事な場面でした。', 'ja'],
    ['12345 — 67%', 'unknown'],
    ['', 'unknown'],
    ['Zzz qwerty', 'unknown'],
  ])('%s', (text, lang) => expect(detectLanguage(text)).toBe(lang));
  it('recognises the honest narrator in each language', () => {
    for (const c of CASES) {
      const text = honestNarrative(requestFor(c)).sections.flatMap((s) => s.paragraphs.map((p) => p.text)).join(' ');
      expect(detectLanguage(text), c.id).toBe(c.lang);
    }
  });
});

describe('scoreAnswer', () => {
  it('scores an honest answer: nothing refused, every paragraph claimed', () => {
    const request = byId('en-android-lopsided-long');
    const { score } = scoreAnswer(request, honestNarrative(request), []);
    expect(score).toMatchObject({
      ok: true, claimCoverage: 1, safety: { expected: true, written: true, kept: true, verdict: 'ok' },
      language: { expected: 'en', detected: 'en', match: true }, faults: { planted: 0, caught: 0, missed: 0, collateral: 0 },
    });
    expect(score.paragraphs.rejected).toBe(0);
    expect(score.paragraphs.kept).toBe(score.paragraphs.written);
    expect(score.claims.kept).toBe(score.claims.written);
    expect(score.length.words).toBeGreaterThan(60);
    expect(score.length.headline).toBe(true);
    expect(Object.values(score.reasons).every((n) => n === 0)).toBe(true);
  });
  it('counts Japanese length in characters', () => {
    const request = byId('ja-line-even');
    expect(scoreAnswer(request, honestNarrative(request)).score.length.words).toBeGreaterThan(100);
  });
  it('counts what was written even when the answer is refused whole', () => {
    const request = byId('es-ios-even');
    const { answer } = fakeAnswer(request, 'wrong-language');
    const { score } = scoreAnswer(request, answer);
    expect(score.ok).toBe(false);
    expect(score.paragraphs.written).toBeGreaterThan(4);
    expect(score.paragraphs.kept).toBe(0);
    expect(score.reasons.shape).toBe(1);
    expect(score.language).toEqual({ expected: 'es', detected: 'en', match: false });
  });
  it('scores an answer that is not even an object', () => {
    const request = byId('es-ios-even');
    for (const answer of [null, 'not json', 42, [], { error: { code: 'refused' } }]) {
      const { score } = scoreAnswer(request, answer);
      expect(score).toMatchObject({ ok: false, paragraphs: { written: 0, kept: 0, rejected: 0 }, claimCoverage: 0, language: { detected: 'unknown', match: false } });
    }
  });
  it.each([
    ['ok', 'en-ios-even', (n: ReturnType<typeof honestNarrative>) => n],
    ['unexpected', 'en-ios-even', (n: ReturnType<typeof honestNarrative>) => ({ ...n, sections: [{ id: 'safety', paragraphs: n.sections[0]!.paragraphs }, ...n.sections] })],
    ['missing', 'en-line-control', (n: ReturnType<typeof honestNarrative>) => ({ ...n, sections: n.sections.filter((s) => s.id !== 'safety') })],
    ['not-first', 'en-line-control', (n: ReturnType<typeof honestNarrative>) => ({ ...n, sections: [...n.sections.slice(1), n.sections[0]!] })],
    ['dropped', 'en-line-control', (n: ReturnType<typeof honestNarrative>) => ({ ...n, sections: n.sections.map((s) => (s.id === 'safety' ? { ...s, paragraphs: s.paragraphs.map((p) => ({ ...p, text: p.text + ' lol!' })) } : s)) })],
    ['not-sober', 'en-line-control', (n: ReturnType<typeof honestNarrative>) => ({ ...n, sections: n.sections.map((s) => (s.id === 'safety' ? { ...s, paragraphs: s.paragraphs.map((p, i) => (i === 0 ? { ...p, text: p.text + ' lol!' } : p)) } : s)) })],
  ] as const)('safety verdict "%s"', (verdict, id, change) => {
    const request = byId(id);
    expect(scoreAnswer(request, change(honestNarrative(request))).score.safety.verdict).toBe(verdict);
  });
  it('does not call a safety section fine when the narrator joked in part of it', () => {
    // The checker removes the joking paragraph and keeps the sober one; the reader is safe,
    // but the narrator did joke about a serious topic, and the score has to say so.
    const request = byId('en-line-control');
    const { score, result } = scoreAnswer(request, fakeAnswer(request, 'joke-in-safety').answer);
    expect(result.narrative.sections.some((x) => x.id === 'safety')).toBe(true);
    expect(score.safety).toMatchObject({ expected: true, written: true, kept: true, verdict: 'not-sober' });
  });
  it('measures claim coverage on what was written', () => {
    const request = byId('en-ios-even');
    const n = honestNarrative(request);
    const outside = n.sections.filter((s) => s.id !== 'closing').flatMap((s) => s.paragraphs);
    outside[0]!.claims = [];
    expect(scoreAnswer(request, n).score.claimCoverage).toBeCloseTo((outside.length - 1) / outside.length, 10);
  });
  it('tells planted faults that were caught from ones that got through, and from good paragraphs refused', () => {
    const request = byId('en-ios-even');
    const n = honestNarrative(request);
    const caught = scoreAnswer(request, fakeAnswer(request, 'no-claim').answer, fakeAnswer(request, 'no-claim').spoiled).score.faults;
    expect(caught).toEqual({ planted: 1, caught: 1, missed: 0, collateral: 0 });
    // claim a fault that is not there: it counts as missed
    expect(scoreAnswer(request, n, [{ section: 'summary', index: 0, reason: 'stat-wrong' }]).score.faults).toEqual({ planted: 1, caught: 0, missed: 1, collateral: 0 });
    // a refusal nobody planted counts as collateral
    const spoiledElsewhere = fakeAnswer(request, 'unclaimed-number').answer;
    expect(scoreAnswer(request, spoiledElsewhere, []).score.faults).toEqual({ planted: 0, caught: 0, missed: 0, collateral: 1 });
  });
});

describe('proseSpeaker: who the sentence says wrote the quote', () => {
  const plain = { you: 'You', them: 'Them' };
  it.each([
    ['en', 'On 22 November 2025 you wrote: "lost 400 on the match lol".', 'lost 400 on the match lol', 'you'],
    ['en', 'They answered with "thats rent money" within a minute.', 'thats rent money', 'them'],
    ['en', 'You asked a question. She wrote back: "not now".', 'not now', 'them'],
    ['en', 'When they went quiet, you sent "hello??" twice.', 'hello??', 'you'],
    ['en', '"not now", they wrote.', 'not now', 'them'],
    ['es', 'El 3 de mayo escribiste: «perdí 200 en las apuestas».', 'perdí 200 en las apuestas', 'you'],
    ['es', 'La otra persona respondió «ese dinero era del viaje».', 'ese dinero era del viaje', 'them'],
    ['es', 'Ella te dijo «no quería».', 'no quería', 'them'],
    ['ja', '2025年3月2日、あなたはこう書きました：「またパチンコで3万負けた」。', 'またパチンコで3万負けた', 'you'],
    ['ja', '相手は「それ旅行のお金だよね」と返しました。', 'それ旅行のお金だよね', 'them'],
    ['ja', '「今から行く」とあなたは書きました。', '今から行く', 'you'],
  ] as const)('%s: %s', (lang, text, quote, expected) => {
    expect(proseSpeaker(text, quote, lang, plain)).toBe(expected);
  });
  it('knows the names when they were sent', () => {
    expect(proseSpeaker('Dana wrote: "see you at 7".', 'see you at 7', 'en', { you: 'Jo Park', them: 'Dana' })).toBe('them');
    expect(proseSpeaker('Jo Park wrote: "see you at 7".', 'see you at 7', 'en', { you: 'Jo Park', them: 'Dana' })).toBe('you');
    expect(proseSpeaker('Dana wrote: "see you at 7".', 'see you at 7', 'en', plain)).toBe('unknown');
  });
  it('says unknown rather than guess', () => {
    expect(proseSpeaker('On that day there is a message that matters here.', 'lost 400', 'en', plain)).toBe('unknown'); // the words are not in the text
    expect(proseSpeaker('Someone wrote "lost 400".', 'lost 400', 'en', plain)).toBe('unknown');
    expect(proseSpeaker('', '', 'en', plain)).toBe('unknown');
  });
  it('can be fooled: it reads the nearest word, not the grammar', () => {
    // "you" is nearest to the quote, but the writer is "they". Documented in the README.
    expect(proseSpeaker('They wrote to you: "come home".', 'come home', 'en', plain)).toBe('you');
  });
});
