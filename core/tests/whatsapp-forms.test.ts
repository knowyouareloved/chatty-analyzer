import { describe, expect, it } from 'vitest';
import { mergeChats, parseChat } from '../src/index';
import { usualForm } from '../src/whatsapp-forms';

type Line = (date: string, hour: number, who: string, text: string) => string;
const twelve = (h: number): number => h % 12 || 12;
const FORMS: Record<string, Line> = {
  'a. m., as phones in Mexico write it': (d, h, w, x) => `${d}, ${twelve(h)}:05 ${h < 12 ? 'a. m.' : 'p. m.'} - ${w}: ${x}`,
  'the same with spaces that do not break': (d, h, w, x) => `${d}, ${twelve(h)}:05\u202f${h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'} - ${w}: ${x}`,
  'a.m.': (d, h, w, x) => `${d} ${twelve(h)}:05 ${h < 12 ? 'a.m.' : 'p.m.'} - ${w}: ${x}`,
  'an iPhone': (d, h, w, x) => `\u200e[${d}, ${twelve(h)}:05:13 ${h < 12 ? 'a. m.' : 'p. m.'}] ${w}: ${x}`,
  'dots': (d, h, w, x) => `${d.replaceAll('/', '.')}, ${h}:05 - ${w}: ${x}`,
  'dashes': (d, h, w, x) => `${d.replaceAll('/', '-')} ${h}:05 - ${w}: ${x}`,
};
const write = (f: Line): string => [f('13/1/24', 10, 'Ana', 'hola'), f('13/1/24', 20, 'Leo', '¿qué tal?\nyo bien, a las 10:05 a. m. salgo'), f('14/1/24', 0, 'Ana', 'bien: muy bien'), f('14/1/24', 12, 'Leo', 'ok')].join('\n');

describe('lines that begin a little differently', () => {
  it.each(Object.entries(FORMS))('%s', (_name, f) => {
    const r = parseChat(write(f));
    expect(r).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: true, linesUnparsed: 0 });
    expect(r.messages.map((m) => [m.iso.slice(0, 16), m.sender, m.text])).toEqual([
      ['2024-01-13T10:05', 'Ana', 'hola'], ['2024-01-13T20:05', 'Leo', '¿qué tal?\nyo bien, a las 10:05 a. m. salgo'], ['2024-01-14T00:05', 'Ana', 'bien: muy bien'], ['2024-01-14T12:05', 'Leo', 'ok'],
    ]);
  });
  it('month first is found the same way', () => {
    expect(parseChat('1/13/24, 10:05 a. m. - Ana: hola\n1/14/24, 10:05 p. m. - Leo: hey')).toMatchObject({ dateOrder: 'mdy', dateOrderDecided: true });
  });
  it('a quoted line changes nothing in a chat of the usual form', () => {
    const text = '13/01/2024, 10:00 - Ana: look\n13/1/24, 10:05 a. m. - Leo: hola\n13/01/2024, 10:01 - Leo: ok';
    expect(parseChat(text).messages.map((m) => m.text)).toEqual(['look\n13/1/24, 10:05 a. m. - Leo: hola', 'ok']);
  });
  it('is no message without a name, with half a bracket, or with mixed separators', () => {
    expect(usualForm(['13/1/24, 10:05 a. m. - Los mensajes están cifrados', '[13/1/24, 10:05 - Ana: x', '13/1-24, 10:05 - Ana: x', '3.5 is a number: yes', '13.1.24 lunch: soup']).headers).toBe(0);
  });
  it('the other clock setting on the same phone is the same chat', () => {
    const a = parseChat(write((d, h, w, x) => `${d}, ${h}:05 - ${w}: ${x}`)).messages;
    expect(mergeChats(a, parseChat(write(FORMS['a. m., as phones in Mexico write it'] as Line)).messages)).toMatchObject({ added: 0, already: 4 });
  });
  it('stays fast on a hostile text', () => {
    for (const line of [`1/1/24, 1:00${' '.repeat(50_000)}`, `1/1/24, 1:00 - ${'a'.repeat(50_000)}`, '1/1/24 '.repeat(8000)]) {
      const t = performance.now();
      usualForm(Array.from({ length: 20 }, () => line));
      expect(performance.now() - t).toBeLessThan(1000);
    }
  });
});
