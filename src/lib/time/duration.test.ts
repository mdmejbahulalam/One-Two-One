import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatMinutes,
  hoursDecimal,
  isIsoDate,
  parseDuration,
  todayIn,
  valueOf,
  weekDays,
  weekStart,
} from './duration';

describe('parseDuration', () => {
  it.each([
    ['1h 30m', 90],
    ['1h30m', 90],
    ['1.5h', 90],
    ['1,25 h', 75],
    ['2 hours', 120],
    ['45m', 45],
    ['45 min', 45],
    ['90', 90],
    ['1:30', 90],
    ['0:05', 5],
    [' 3h ', 180],
    ['24h', 1440],
  ])('%s → %i', (input, out) => {
    expect(parseDuration(input)).toBe(out);
  });

  it.each(['', '0', '0m', 'abc', '25h', '1441', '1:75', 'h', '-5', '1h 30'])(
    'rejects %j',
    (input) => {
      expect(parseDuration(input)).toBeNull();
    },
  );
});

describe('parseDuration with a larger limit', () => {
  it('accepts estimates past a day', () => {
    expect(parseDuration('40h', 999 * 60)).toBe(2400);
    expect(parseDuration('40h')).toBeNull();
    expect(parseDuration('1000h', 999 * 60)).toBeNull();
  });
});

describe('formatting and money', () => {
  it('formats minutes', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(605)).toBe('10h 5m');
    expect(hoursDecimal(90)).toBe('1.50');
    expect(hoursDecimal(20)).toBe('0.33');
  });
  it('values time at an hourly rate', () => {
    expect(valueOf(90, 12000)).toBe(18000);
    expect(valueOf(1, 10000)).toBe(167);
    expect(valueOf(0, 10000)).toBe(0);
  });
});

describe('weeks', () => {
  it('starts weeks on Monday and lists seven days', () => {
    expect(weekStart('2026-12-24')).toBe('2026-12-21'); // Thursday
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('validates dates and finds today in a zone', () => {
    expect(isIsoDate('2026-12-24')).toBe(true);
    expect(isIsoDate('2026-13-40')).toBe(false);
    expect(isIsoDate('24/12/2026')).toBe(false);
    const now = new Date('2026-12-24T23:30:00Z');
    expect(todayIn('UTC', now)).toBe('2026-12-24');
    expect(todayIn('Asia/Dhaka', now)).toBe('2026-12-25');
  });
});
