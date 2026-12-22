import { describe, expect, it } from 'vitest';
import {
  addDaysToDate,
  formatDateTime,
  formatDueDate,
  isDateOnly,
  isOverdue,
  isValidTimeZone,
  todayInTimeZone,
} from './dates';

describe('dates', () => {
  it('validates IANA timezones', () => {
    expect(isValidTimeZone('Asia/Dhaka')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('formats UTC instants in the workspace timezone', () => {
    expect(formatDateTime('2026-12-22T23:30:00Z', 'Asia/Dhaka')).toBe('23 Dec 2026, 05:30');
    expect(formatDateTime(new Date('2026-12-22T23:30:00Z'), 'America/New_York')).toBe(
      '22 Dec 2026, 18:30',
    );
    expect(() => formatDateTime('nope', 'UTC')).toThrow(RangeError);
  });

  it('computes today per timezone', () => {
    const now = new Date('2026-12-22T20:00:00Z');
    expect(todayInTimeZone('UTC', now)).toBe('2026-12-22');
    expect(todayInTimeZone('Pacific/Auckland', now)).toBe('2026-12-23');
  });

  it('handles date-only values without timezone shifts', () => {
    expect(isDateOnly('2026-02-29')).toBe(false);
    expect(isDateOnly('2028-02-29')).toBe(true);
    expect(isDateOnly('2026-1-1')).toBe(false);
    expect(formatDueDate('2026-12-31')).toBe('31 Dec 2026');
    expect(() => formatDueDate('31/12/2026')).toThrow(RangeError);
  });

  it('adds days across month and year ends', () => {
    expect(addDaysToDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysToDate('2028-03-01', -1)).toBe('2028-02-29');
    expect(() => addDaysToDate('2026-12-30', 1.5)).toThrow(RangeError);
  });

  it('detects overdue dates in the workspace timezone', () => {
    const now = new Date('2026-12-22T20:00:00Z');
    expect(isOverdue('2026-12-22', 'Pacific/Auckland', now)).toBe(true);
    expect(isOverdue('2026-12-22', 'UTC', now)).toBe(false);
  });
});
