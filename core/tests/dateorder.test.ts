import { describe, expect, it } from 'vitest';
import { voteDateOrder } from '../src/dateorder';

const d = (a: string, b: string) => ({ a, b });

describe('voteDateOrder', () => {
  it('decides day-first when a first number is above 12', () => {
    expect(voteDateOrder([d('03', '04'), d('13', '04'), d('14', '04')])).toEqual({ order: 'dmy', decided: true, dayFirstVotes: 2, monthFirstVotes: 0 });
  });
  it('decides month-first when a second number is above 12', () => {
    expect(voteDateOrder([d('12', '31'), d('1', '1')])).toMatchObject({ order: 'mdy', decided: true });
  });
  it('falls back to day-first, undecided, when every date reads both ways', () => {
    expect(voteDateOrder([d('01', '02'), d('12', '12'), null])).toMatchObject({ order: 'dmy', decided: false });
    expect(voteDateOrder([])).toMatchObject({ order: 'dmy', decided: false });
  });
  it('lets the majority win when a few lines disagree, and stays undecided on a tie', () => {
    expect(voteDateOrder([d('25', '1'), d('26', '1'), d('1', '25')])).toMatchObject({ order: 'dmy', decided: true });
    expect(voteDateOrder([d('25', '1'), d('1', '25')])).toMatchObject({ order: 'dmy', decided: false });
    expect(voteDateOrder([d('25', '1'), d('1', '25'), d('2', '25')])).toMatchObject({ order: 'mdy', decided: true });
  });
  it('ignores dates that are impossible both ways', () => {
    expect(voteDateOrder([d('31', '31'), d('0', '25'), d('99', '0')])).toMatchObject({ decided: false, dayFirstVotes: 0, monthFirstVotes: 0 });
  });
});
