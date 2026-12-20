import { describe, expect, it } from 'vitest';
import { formatters } from './format';

const en = formatters('en');
const es = formatters('es');
const ja = formatters('ja');
const units = { min: 'min' };

describe('number formatting', () => {
  it('groups thousands the way PRODUCT.md shows', () => {
    expect(en.int(11739)).toBe('11,739');
    expect(es.int(11739)).toBe('11.739');
    expect(ja.int(11739)).toBe('11,739');
  });

  it('keeps at most one decimal', () => {
    expect(en.decimal(5)).toBe('5');
    expect(en.decimal(2.25)).toBe('2.3');
    expect(es.decimal(2.5)).toBe('2,5');
  });

  it('formats a share as a percentage without inventing precision', () => {
    expect(en.percent(0.113)).toBe('11.3%');
    expect(ja.percent(0.113)).toBe('11.3%');
    expect(es.percent(0.113).replace(/\s/g, ' ')).toBe('11,3 %');
    expect(en.percent(0)).toBe('0%');
    expect(en.percent(1)).toBe('100%');
  });
});

describe('date formatting', () => {
  it('matches the examples in PRODUCT.md', () => {
    expect(en.date('2025-01-10')).toBe('10 Jan 2025');
    expect(es.date('2025-01-10')).toBe('10 ene 2025');
    expect(ja.date('2025-01-10')).toBe('2025年1月10日');
  });

  it('accepts a full ISO time and never shifts the day', () => {
    expect(en.date('2026-03-01T23:15:00')).toBe('1 Mar 2026');
    expect(en.date('2025-01-01T00:00:00')).toBe('1 Jan 2025');
    expect(ja.date('2025-12-31T23:59:59')).toBe('2025年12月31日');
  });

  it('formats months for captions and axes', () => {
    expect(en.month('2025-05')).toBe('May 2025');
    expect(es.month('2025-05')).toBe('mayo de 2025');
    expect(ja.month('2025-05')).toBe('2025年5月');
    expect(en.monthShort('2025-05')).toBe('May');
    expect(ja.monthShort('2025-12')).toBe('12月');
    expect(en.year('2026-01')).toBe('2026');
  });

  it('formats a day without its year', () => {
    expect(en.dayMonth('2025-07-31')).toBe('31 Jul');
    expect(ja.dayMonth('2025-07-31')).toBe('7月31日');
  });
});

describe('hour formatting', () => {
  it('reads naturally in each language', () => {
    expect([0, 9, 12, 15, 23].map(en.hour)).toEqual(['12 am', '9 am', '12 pm', '3 pm', '11 pm']);
    expect(es.hour(15)).toBe('15:00');
    expect(ja.hour(15)).toBe('15時');
    expect(ja.hour(0)).toBe('0時');
  });

  it('has a short form for chart ticks', () => {
    expect([0, 6, 12, 18].map(en.hourTick)).toEqual(['12a', '6a', '12p', '6p']);
    expect(es.hourTick(18)).toBe('18');
  });
});

describe('duration formatting', () => {
  it('uses minutes up to two hours', () => {
    expect(en.duration(5, units)).toEqual({ value: '5', unit: 'min' });
    expect(en.duration(2.5, units)).toEqual({ value: '2.5', unit: 'min' });
    expect(en.duration(95, units)).toEqual({ value: '95', unit: 'min' });
    expect(ja.duration(5, { min: '分' })).toEqual({ value: '5', unit: '分' });
  });

  it('switches to hours from Intl beyond that', () => {
    expect(en.duration(150, units)).toEqual({ value: '2.5', unit: 'hr' });
    expect(es.duration(150, units)).toEqual({ value: '2,5', unit: 'h' });
    expect(ja.duration(600, units).value).toBe('10');
  });
});
