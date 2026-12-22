import { describe, expect, it } from 'vitest';
import { CASES } from '../src/chats';
import { fakeAnswer, honestNarrative } from '../src/fake';
import { requestFor } from '../src/requests';
import { detectLanguage, scoreAnswer } from '../src/score';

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

