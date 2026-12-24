import { describe, expect, it } from 'vitest';
import {
  formatPeriod,
  monthPeriod,
  parseReportData,
  previousMonth,
  reportPeriodSchema,
} from './reports';

describe('monthPeriod', () => {
  it('covers the whole month', () => {
    expect(monthPeriod('2026-03')).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    expect(monthPeriod('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthPeriod('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
  it('rejects bad input', () => {
    expect(monthPeriod('2026-13')).toBeNull();
    expect(monthPeriod('March')).toBeNull();
  });
});

describe('previousMonth', () => {
  it('steps back across years', () => {
    expect(previousMonth('2026-03-15')).toBe('2026-02');
    expect(previousMonth('2027-01-01')).toBe('2026-12');
  });
});

describe('formatPeriod', () => {
  it('formats a range and a single day', () => {
    expect(formatPeriod('2026-03-01', '2026-03-31')).toBe('1 Mar 2026 – 31 Mar 2026');
    expect(formatPeriod('2026-03-05', '2026-03-05')).toBe('5 Mar 2026');
  });
});

describe('reportPeriodSchema', () => {
  it('turns a month into dates', () => {
    expect(reportPeriodSchema.parse({ mode: 'month', month: '2026-04' })).toEqual({
      start: '2026-04-01',
      end: '2026-04-30',
    });
  });
  it('checks custom dates', () => {
    expect(
      reportPeriodSchema.safeParse({ mode: 'custom', start: '2026-04-10', end: '2026-04-01' })
        .success,
    ).toBe(false);
    expect(
      reportPeriodSchema.parse({ mode: 'custom', start: '2026-04-01', end: '2026-04-10' }),
    ).toEqual({
      start: '2026-04-01',
      end: '2026-04-10',
    });
  });
});

describe('parseReportData', () => {
  it('fills defaults for missing sections', () => {
    const d = parseReportData({
      time: { minutes: 90, projects: [{ project: 'SEO', minutes: 90 }] },
    });
    expect(d.time.minutes).toBe(90);
    expect(d.tasks_done).toEqual({ count: 0, items: [] });
    expect(d.upcoming).toEqual([]);
  });
  it('ignores malformed sections instead of failing', () => {
    expect(parseReportData({ invoices: 'nope' }).invoices).toEqual({ issued: [], paid: [] });
    expect(parseReportData(null).change_requests.opened).toBe(0);
  });
});
