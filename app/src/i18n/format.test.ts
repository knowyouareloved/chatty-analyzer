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
  it('is 24-hour and the same in every language, as in the mockups', () => {
    expect([0, 9, 14, 23].map(en.hour)).toEqual(['00:00', '09:00', '14:00', '23:00']);
    expect(es.hour(14)).toBe('14:00');
    expect(ja.hour(14)).toBe('14:00');
  });

  it('has a two-digit form for chart ticks', () => {
    expect([0, 6, 12, 18].map(en.hourTick)).toEqual(['00', '06', '12', '18']);
  });
});

describe('axis numbers', () => {
  it('stay whole under a thousand and shorten above', () => {
    expect(en.compact(0)).toBe('0');
    expect(en.compact(600)).toBe('600');
    expect(en.compact(1200)).toBe('1.2k');
    expect(en.compact(25000)).toBe('25k');
    expect(es.compact(1200)).toBe('1,2k');
  });
});

describe('the day RUMU did something', () => {
  const at = (iso: string, zone: string) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      return formatters('en').day(new Date(iso).getTime());
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  };
  it('is the day on this device, not in Greenwich', () => {
    expect(at('2026-12-23T23:00:00Z', 'Asia/Tokyo')).toBe('24 Dec 2026'); // eight in the morning in Tokyo
    expect(at('2026-12-24T03:00:00Z', 'America/Monterrey')).toBe('23 Dec 2026'); // nine in the evening in Monterrey
    expect(at('2026-12-24T12:00:00Z', 'Europe/Madrid')).toBe('24 Dec 2026');
  });
});

describe('a number and its unit in a sentence', () => {
  it('are one word, that no line can end in', () => {
    expect(formatters('en').amount('5', 'min')).toBe('5\u00a0min');
    expect(formatters('es').amount('2,5', 'h')).toBe('2,5\u00a0h');
    expect(formatters('ja').amount('5', '分')).toBe('5\u2060分');
    // The space that Intl writes before the Spanish sign does not break either.
    expect(formatters('es').percent(0.113)).toBe('11,3\u00a0%');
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

describe('dates do not move with the time zone of the device', () => {
  // Chat times are wall-clock times: a message sent on 10 January is on 10 January for
  // every reader. Without `timeZone: 'UTC'` a phone west of Greenwich showed 9 January.
  it.each(['America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Tokyo'])('formats the same day in %s', (zone) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      const f = formatters('en');
      expect(f.date('2025-01-10T00:30:00')).toBe('10 Jan 2025');
      expect(f.date('2025-01-10T23:30:00')).toBe('10 Jan 2025');
      expect(f.month('2025-01')).toBe('January 2025');
      expect(f.monthShort('2025-01')).toBe('Jan');
      expect(formatters('ja').date('2025-01-10')).toBe('2025年1月10日');
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
});

describe('weekdays', () => {
  it('names the days Monday first, long and short, in each language', () => {
    expect(formatters('en').weekday(1)).toBe('Monday');
    expect(formatters('en').weekday(7)).toBe('Sunday');
    expect(formatters('en').weekdayShort(6)).toBe('Sat');
    expect(formatters('es').weekday(6)).toBe('sábado');
    expect(formatters('ja').weekday(3)).toBe('水曜日');
    expect(formatters('ja').weekdayShort(3)).toBe('水');
  });
});

describe('dateTime', () => {
  it('writes the day and the time of a message as exported, with no time zone shift', () => {
    expect(formatters('en').dateTime('2025-04-03T16:11:15')).toBe('3 Apr 2025 16:11');
    expect(formatters('ja').dateTime('2025-04-03T00:05:00')).toBe('2025年4月3日 00:05');
    expect(formatters('en').dateTime('2025-04-03')).toBe('3 Apr 2025');
  });
});
