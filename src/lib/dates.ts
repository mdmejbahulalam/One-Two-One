/**
 * Dates: store timestamptz in UTC; display in the workspace IANA timezone.
 * Due dates are calendar dates ("yyyy-MM-dd"), never timestamps.
 */
import { formatInTimeZone } from 'date-fns-tz';
import { isValid, parseISO } from 'date-fns';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function toDate(value: Date | string): Date {
  const d = typeof value === 'string' ? parseISO(value) : value;
  if (!isValid(d)) throw new RangeError(`Invalid date: ${String(value)}`);
  return d;
}

/** "22 Dec 2026, 14:05" in the given timezone. */
export function formatDateTime(value: Date | string, timeZone: string): string {
  return formatInTimeZone(toDate(value), timeZone, 'd MMM yyyy, HH:mm');
}

/** Today's calendar date in a timezone, e.g. "2026-12-22". */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  return formatInTimeZone(now, timeZone, 'yyyy-MM-dd');
}

export function isDateOnly(value: string): boolean {
  if (!DATE_ONLY_RE.test(value)) return false;
  // Pure UTC arithmetic: local-time parsing would shift dates in non-UTC zones.
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Format a due date ("2026-12-31") without any timezone shift → "31 Dec 2026". */
export function formatDueDate(value: string): string {
  if (!isDateOnly(value)) throw new RangeError(`Invalid due date: ${value}`);
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Add calendar days to a due date ("2026-12-30" + 3 → "2027-01-02"). */
export function addDaysToDate(value: string, days: number): string {
  if (!isDateOnly(value)) throw new RangeError(`Invalid date: ${value}`);
  if (!Number.isInteger(days)) throw new RangeError('days must be an integer');
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  // Date.UTC normalises day overflow; no local time involved (DST-safe).
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** True when a due date is before today in the workspace timezone. */
export function isOverdue(dueDate: string, timeZone: string, now: Date = new Date()): boolean {
  if (!isDateOnly(dueDate)) throw new RangeError(`Invalid due date: ${dueDate}`);
  return dueDate < todayInTimeZone(timeZone, now);
}
