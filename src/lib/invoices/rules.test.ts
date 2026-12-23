import { describe, expect, it } from 'vitest';
import {
  bpsToPercent,
  deriveInvoiceStatus,
  nextRunDate,
  percentToBps,
  reminderDates,
  remindersDueNow,
  taxMinor,
  upcomingRuns,
} from './rules';

describe('deriveInvoiceStatus', () => {
  const base = { totalMinor: 10000, paidMinor: 0, dueDate: '2027-03-10', today: '2027-03-01' };
  it('keeps drafts and void invoices as they are', () => {
    expect(deriveInvoiceStatus({ ...base, status: 'draft', dueDate: '2020-01-01' })).toBe('draft');
    expect(deriveInvoiceStatus({ ...base, status: 'void', paidMinor: 10000 })).toBe('void');
  });
  it('moves through sent → partial → paid with payments', () => {
    expect(deriveInvoiceStatus({ ...base, status: 'sent' })).toBe('sent');
    expect(deriveInvoiceStatus({ ...base, status: 'sent', paidMinor: 2500 })).toBe('partial');
    expect(deriveInvoiceStatus({ ...base, status: 'partial', paidMinor: 10000 })).toBe('paid');
  });
  it('is overdue after the due date unless paid', () => {
    expect(deriveInvoiceStatus({ ...base, status: 'sent', today: '2027-03-11' })).toBe('overdue');
    expect(
      deriveInvoiceStatus({ ...base, status: 'partial', paidMinor: 1, today: '2027-03-11' }),
    ).toBe('overdue');
    expect(
      deriveInvoiceStatus({ ...base, status: 'overdue', paidMinor: 10000, today: '2027-04-01' }),
    ).toBe('paid');
  });
  it('is not overdue on the due date itself', () => {
    expect(deriveInvoiceStatus({ ...base, status: 'sent', today: '2027-03-10' })).toBe('sent');
  });
});

describe('nextRunDate', () => {
  it('clamps month ends and comes back to the anchor day', () => {
    expect(nextRunDate('2027-01-31', 'monthly', 31)).toBe('2027-02-28');
    expect(nextRunDate('2027-02-28', 'monthly', 31)).toBe('2027-03-31');
    expect(nextRunDate('2027-03-31', 'monthly', 31)).toBe('2027-04-30');
  });
  it('handles leap years', () => {
    expect(nextRunDate('2028-01-31', 'monthly', 31)).toBe('2028-02-29');
    expect(nextRunDate('2028-02-29', 'yearly', 29)).toBe('2029-02-28');
    expect(nextRunDate('2029-02-28', 'yearly', 29)).toBe('2030-02-28');
    expect(nextRunDate('2031-02-28', 'yearly', 29)).toBe('2032-02-29');
  });
  it('steps quarterly and across years', () => {
    expect(nextRunDate('2027-11-30', 'quarterly', 30)).toBe('2028-02-29');
    expect(nextRunDate('2027-12-15', 'monthly', 15)).toBe('2028-01-15');
  });
  it('lists upcoming runs until the end date', () => {
    expect(upcomingRuns('2027-01-31', 'monthly', 4)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(upcomingRuns('2027-01-15', 'monthly', 12, '2027-03-15')).toEqual([
      '2027-01-15',
      '2027-02-15',
      '2027-03-15',
    ]);
  });
});

describe('reminders', () => {
  it('lists reminder dates around the due date', () => {
    expect(reminderDates('2027-03-01', [7, -3, 0, 0])).toEqual([
      '2027-02-26',
      '2027-03-01',
      '2027-03-08',
    ]);
  });
  it('fires by the workspace date, not UTC', () => {
    // 23:30 UTC on 25 Feb is already 26 Feb in Dhaka (UTC+6) but still 25 Feb in New York.
    const now = new Date('2027-02-25T23:30:00Z');
    const invoice = { status: 'sent' as const, dueDate: '2027-03-01', offsets: [-3, 0, 7] };
    expect(remindersDueNow({ ...invoice, now, timeZone: 'Asia/Dhaka' })).toEqual([-3]);
    expect(remindersDueNow({ ...invoice, now, timeZone: 'America/New_York' })).toEqual([]);
    expect(remindersDueNow({ ...invoice, now, timeZone: 'UTC' })).toEqual([]);
  });
  it('stops once paid', () => {
    const now = new Date('2027-03-01T12:00:00Z');
    expect(
      remindersDueNow({
        status: 'paid',
        dueDate: '2027-03-01',
        offsets: [0],
        now,
        timeZone: 'UTC',
      }),
    ).toEqual([]);
    expect(
      remindersDueNow({
        status: 'overdue',
        dueDate: '2027-02-22',
        offsets: [7],
        now,
        timeZone: 'UTC',
      }),
    ).toEqual([7]);
  });
});

describe('tax', () => {
  it('parses and prints percentages', () => {
    expect(percentToBps('20')).toBe(2000);
    expect(percentToBps('7.5')).toBe(750);
    expect(percentToBps('0')).toBe(0);
    expect(() => percentToBps('101')).toThrow();
    expect(() => percentToBps('abc')).toThrow();
    expect(bpsToPercent(750)).toBe('7.5');
    expect(bpsToPercent(2000)).toBe('20');
    expect(bpsToPercent(1225)).toBe('12.25');
  });
  it('rounds tax half up like the database', () => {
    expect(taxMinor(2100, 2000)).toBe(420);
    expect(taxMinor(1005, 1000)).toBe(101);
  });
});
