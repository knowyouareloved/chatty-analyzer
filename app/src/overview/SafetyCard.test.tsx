import { describe, expect, it } from 'vitest';
import type { SafetyFlag } from '../core';
import { renderScreen } from '../test/app';
import { SafetyCard } from './SafetyCard';

const flag = (name: string, count = 2): SafetyFlag => ({
  flag: name,
  count,
  firstIso: '2025-06-14T22:10:00',
  lastIso: '2025-11-02T01:30:00',
});

describe('SafetyCard', () => {
  it('renders nothing when the core found nothing', () => {
    expect(renderScreen(<SafetyCard flags={[]} />).container.innerHTML).toBe('');
  });

  it('is a region named by its serious title, in the warn style', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('control')]} />);
    const section = container.querySelector('section')!;
    expect(section.className).toBe('card card--warn');
    expect(document.getElementById(section.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Parts of this chat deserve to be taken seriously.',
    );
    expect(container.querySelector('.card__label')!.textContent).toBe('Read this first');
  });

  it('says what it is and what it is not', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('control')]} />);
    expect(container.textContent).toContain(
      'RUMU found messages that mention the topics below. It only matches words, so it can be wrong. It is not judging you or them.',
    );
  });

  it('lists each topic with its count and first and last date, in the core\'s order', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('substances', 3), flag('control', 2)]} />);
    const rows = Array.from(container.querySelectorAll('.facts li'));
    expect(rows.map((li) => li.querySelector('strong')!.textContent)).toEqual(['Alcohol and drugs', 'Control and checking up']);
    expect(rows[0]!.querySelector('.small')!.textContent).toBe('3 messages · 14 Jun 2025 – 2 Nov 2025');
    expect(rows[0]!.querySelector('.nowrap')!.textContent).toBe('14 Jun 2025 – 2 Nov 2025');
  });

  it('gives several messages on one day that day, not a range from a day to itself', () => {
    const sameDay: SafetyFlag = { flag: 'control', count: 3, firstIso: '2025-06-14T09:00:00', lastIso: '2025-06-14T23:10:00' };
    const { container } = renderScreen(<SafetyCard flags={[sameDay]} />);
    expect(container.querySelector('.facts .small')!.textContent).toBe('3 messages · 14 Jun 2025');
  });

  it('gives a single message one date instead of a range, and no "1 messages"', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('control', 1)]} />);
    expect(container.querySelector('.facts .small')!.textContent).toBe('1 message · 14 Jun 2025');
  });

  it('has words for all six topics in all three languages', () => {
    const all = ['consent', 'sexual_health', 'gambling_money', 'substances', 'control', 'crisis'].map((n) => flag(n));
    const labels = (lang: 'en' | 'es' | 'ja') =>
      Array.from(renderScreen(<SafetyCard flags={all} />, { lang }).container.querySelectorAll('.facts strong')).map((e) => e.textContent);
    expect(labels('en')).toEqual(['Consent', 'Sexual health', 'Money and gambling', 'Alcohol and drugs', 'Control and checking up', 'Crisis and self-harm']);
    expect(labels('es')).toEqual(['Consentimiento', 'Salud sexual', 'Dinero y apuestas', 'Alcohol y drogas', 'Control y vigilancia', 'Crisis y autolesiones']);
    expect(labels('ja')).toEqual(['同意', '性の健康', 'お金・ギャンブル', 'お酒・薬物', '束縛・監視', 'つらい気持ち・自傷']);
  });

  it('always gives the emergency line, and the crisis line only with the crisis flag', () => {
    const without = renderScreen(<SafetyCard flags={[flag('control')]} />).container.textContent!;
    expect(without).toContain('If anyone is in danger right now, call your local emergency number.');
    expect(without).not.toContain('talk to someone today');
    const withCrisis = renderScreen(<SafetyCard flags={[flag('crisis')]} />).container.textContent!;
    expect(withCrisis).toContain('If this is about wanting to hurt yourself, talk to someone today: a person you trust or a crisis line where you live.');
    expect(withCrisis).toContain('If anyone is in danger right now, call your local emergency number.');
  });

  it('has no way to dismiss it and no playful element', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('crisis'), flag('consent')]} />);
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).not.toMatch(/[!！]|\p{Extended_Pictographic}/u);
  });

  it('formats dates for the language and keeps the range together in Japanese', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('control', 12)]} />, { lang: 'ja' });
    expect(container.querySelector('.facts .small')!.textContent).toBe('12\u2060件・2025年6月14日〜2025年11月2日');
    expect(container.querySelector('.nowrap')!.textContent).toBe('2025年6月14日〜2025年11月2日');
  });

  it('does not show a raw identifier for a flag it has no words for', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('some_new_flag'), flag('control')]} />);
    expect(container.textContent).not.toContain('some_new_flag');
    expect(container.querySelectorAll('.facts li')).toHaveLength(1);
  });

  it('still appears when the only flag raised is one it cannot name', () => {
    const { container } = renderScreen(<SafetyCard flags={[flag('some_new_flag')]} />);
    expect(container.querySelector('.card--warn')).not.toBeNull();
    expect(container.textContent).toContain('If anyone is in danger right now');
    expect(container.textContent).not.toContain('some_new_flag');
  });

  it('ignores a flag with a count of zero', () => {
    expect(renderScreen(<SafetyCard flags={[flag('control', 0)]} />).container.innerHTML).toBe('');
  });
});
