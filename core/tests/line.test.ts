import { describe, expect, it } from 'vitest';
import { parseLineTime } from '../src/line';

// NOTE: the LINE export format was implemented from published descriptions (LINE's help
// pages and the open-source parsers line-chat-parser and linelog2py). These tests use
// synthetic text written to those descriptions; nothing here has been checked against a real
// export from the owner's phone yet. Variants covered are listed at the top of src/line.ts.

describe('LINE: time fields', () => {
  it('reads 24-hour times', () => {
    expect(parseLineTime('20:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('0:05')).toEqual({ hour: 0, minute: 5 });
    expect(parseLineTime('09:00')).toEqual({ hour: 9, minute: 0 });
  });
  it('reads English 12-hour times, before or after, any case, with or without space', () => {
    expect(parseLineTime('8:52 PM')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('8:52PM')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('12:05 am')).toEqual({ hour: 0, minute: 5 });
    expect(parseLineTime('12:05 p.m.')).toEqual({ hour: 12, minute: 5 });
    expect(parseLineTime('PM 8:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('8:52\u202fPM')).toEqual({ hour: 20, minute: 52 });
  });
  it('reads Japanese 午前 / 午後 times', () => {
    expect(parseLineTime('午後8:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('午前 8:52')).toEqual({ hour: 8, minute: 52 });
    expect(parseLineTime('午前12:00')).toEqual({ hour: 0, minute: 0 });
    expect(parseLineTime('午後12:30')).toEqual({ hour: 12, minute: 30 });
  });
  it('rejects what is not a time', () => {
    expect(parseLineTime('25:00')).toBeNull();
    expect(parseLineTime('8:60')).toBeNull();
    expect(parseLineTime('13:00 PM')).toBeNull();
    expect(parseLineTime('hello')).toBeNull();
    expect(parseLineTime('8:52 PM ')).toBeNull();
    expect(parseLineTime('')).toBeNull();
  });
});
