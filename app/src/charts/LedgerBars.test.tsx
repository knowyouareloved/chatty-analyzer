import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { LEDGER, LedgerBars, ledgerLength } from './LedgerBars';
import { pill } from './scale';

const rows = [
  { phrase: 'haha / lol', you: 523, them: 510 },
  { phrase: 'baby / babe', you: 0, them: 219 },
];

const draw = () => render(<LedgerBars id="g" rows={rows} count={(n) => `${n}`} alt="Phrases, you and them." />).container;

describe('ledgerLength', () => {
  it('scales to the longest stroke and keeps a small count visible', () => {
    expect(ledgerLength(523, 523, 264)).toBe(264);
    expect(ledgerLength(1, 523, 264)).toBe(LEDGER.stroke);
    expect(ledgerLength(0, 523, 264)).toBe(0);
    expect(ledgerLength(5, 0, 264)).toBe(0);
  });
});

describe('LedgerBars', () => {
  it('is one image named by its sentence, as tall as its rows', () => {
    const svg = draw().querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelector('title')!.textContent).toBe('Phrases, you and them.');
    expect(svg.getAttribute('viewBox')).toBe(`0 0 320 ${2 * LEDGER.row}`);
    for (const g of Array.from(svg.querySelectorAll(':scope > g'))) expect(g.getAttribute('aria-hidden')).toBe('true');
  });

  it('writes each phrase as it is and one stroke per person on a shared scale', () => {
    const c = draw();
    const first = c.querySelector('[data-phrase="haha / lol"]')!;
    expect(first.querySelector('text.phrase')!.textContent).toBe('haha / lol');
    const room = 320 - LEDGER.countRoom;
    expect(first.querySelector('.mark-a')!.getAttribute('d')).toBe(pill(0, room, LEDGER.you, LEDGER.stroke));
    expect(first.querySelector('.mark-b')!.getAttribute('d')).toBe(pill(0, (510 / 523) * room, LEDGER.them, LEDGER.stroke));
  });

  it('draws no stroke for a zero but still writes the 0', () => {
    const second = draw().querySelector('[data-phrase="baby / babe"]')!;
    expect(second.querySelector('.mark-a')).toBeNull();
    expect(Array.from(second.querySelectorAll('text.axis')).map((t) => t.textContent)).toEqual(['0', '219']);
  });
});
