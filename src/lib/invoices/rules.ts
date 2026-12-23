import { addDaysToDate, todayInTimeZone } from '@/lib/dates';

/**
 * Invoice rules shared by the UI and the tests. The database is the authority
 * (migration 0022); these mirror it so screens can preview what it will do.
 */

export type InvoiceStatus = 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'void';
export type RecurringInterval = 'monthly' | 'quarterly' | 'yearly';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  partial: 'Part paid',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Void',
};

/** Statuses that still owe money. */
export const UNPAID_STATUSES = ['sent', 'partial', 'overdue'] as const satisfies InvoiceStatus[];

/**
 * Status after payments and the date, as app.derive_invoice_status and
 * app.mark_overdue_invoices decide it. Draft and void never change by themselves.
 */
export function deriveInvoiceStatus(input: {
  status: InvoiceStatus;
  totalMinor: number;
  paidMinor: number;
  dueDate: string;
  today: string;
}): InvoiceStatus {
  const { status, totalMinor, paidMinor, dueDate, today } = input;
  if (status === 'draft' || status === 'void') return status;
  if (paidMinor >= totalMinor && totalMinor > 0) return 'paid';
  if (dueDate < today) return 'overdue';
  return paidMinor > 0 ? 'partial' : 'sent';
}

const MONTHS: Record<RecurringInterval, number> = { monthly: 1, quarterly: 3, yearly: 12 };

function parseDate(iso: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Invalid date: ${iso}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Next billing date: move 1/3/12 months, then use the anchor day, or the month's last day
 * when the month is shorter (31 → 28/29/30). Mirrors app.next_run_date.
 */
export function nextRunDate(date: string, interval: RecurringInterval, anchorDay: number): string {
  const { y, m } = parseDate(date);
  const index = y * 12 + (m - 1) + MONTHS[interval];
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  const day = Math.min(anchorDay, daysInMonth(ny, nm));
  return `${String(ny)}-${pad(nm)}-${pad(day)}`;
}

/** The next `count` billing dates of a schedule, starting with `from`. */
export function upcomingRuns(
  from: string,
  interval: RecurringInterval,
  count: number,
  endDate?: string | null,
): string[] {
  const anchor = parseDate(from).d;
  const runs: string[] = [];
  let date = from;
  while (runs.length < count && (!endDate || date <= endDate)) {
    runs.push(date);
    date = nextRunDate(date, interval, anchor);
  }
  return runs;
}

/** A calendar date in a time zone, as YYYY-MM-DD. */
export function dateInZone(instant: Date, timeZone: string): string {
  return todayInTimeZone(timeZone, instant);
}

export const addDays = addDaysToDate;

/** The reminder date for each offset (days relative to the due date), sorted. */
export function reminderDates(dueDate: string, offsets: readonly number[]): string[] {
  return [...new Set(offsets)].sort((a, b) => a - b).map((o) => addDays(dueDate, o));
}

/**
 * Offsets whose reminder is due at this instant in the workspace's time zone, as
 * app.queue_reminders decides (an unpaid invoice only).
 */
export function remindersDueNow(input: {
  status: InvoiceStatus;
  dueDate: string;
  offsets: readonly number[];
  now: Date;
  timeZone: string;
}): number[] {
  if (!UNPAID_STATUSES.includes(input.status as (typeof UNPAID_STATUSES)[number])) return [];
  const today = dateInZone(input.now, input.timeZone);
  return [...new Set(input.offsets)].filter((o) => addDays(input.dueDate, o) === today);
}

export function describeOffset(offset: number): string {
  if (offset === 0) return 'on the due date';
  const n = Math.abs(offset);
  const days = `${String(n)} day${n === 1 ? '' : 's'}`;
  return offset < 0 ? `${days} before it is due` : `${days} after it is due`;
}

/** Tax as basis points from a percentage typed by a person: "20" → 2000, "7.5" → 750. */
export function percentToBps(input: string): number {
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!m) throw new RangeError('Use a percentage like 20 or 7.5.');
  const bps = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (bps > 10000) throw new RangeError('Tax cannot be more than 100%.');
  return bps;
}

export function bpsToPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac
    ? `${String(whole)}.${String(frac).padStart(2, '0').replace(/0$/, '')}`
    : String(whole);
}

/** Tax on a subtotal, rounded half up like Postgres round(). */
export function taxMinor(subtotalMinor: number, bps: number): number {
  return Math.round((subtotalMinor * bps) / 10000);
}
