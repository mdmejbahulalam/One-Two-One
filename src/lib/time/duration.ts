/**
 * Durations for time tracking. People type "1h 30m", "1.5h", "90m", "90" (minutes) or
 * "1:30"; everything becomes whole minutes between 1 and 1440 (one day).
 */
export const MAX_MINUTES = 1440;

/** Estimates can run past a day: up to 999 hours. */
export const MAX_ESTIMATE_MINUTES = 999 * 60;

export function parseDuration(input: string, max = MAX_MINUTES): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return null;
  let minutes: number | null = null;
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(s);
  if (clock) {
    minutes = Number(clock[1]) * 60 + Number(clock[2]);
  } else if (/^\d+$/.test(s)) {
    minutes = Number(s);
  } else {
    const m = /^(?:(\d+(?:[.,]\d+)?) ?h(?:ours?|rs?)?)? ?(?:(\d+) ?m(?:in(?:utes?|s)?)?)?$/.exec(s);
    if (m && (m[1] !== undefined || m[2] !== undefined)) {
      const hours = m[1] === undefined ? 0 : Number(m[1].replace(',', '.'));
      minutes = Math.round(hours * 60) + (m[2] === undefined ? 0 : Number(m[2]));
    }
  }
  if (minutes === null || !Number.isFinite(minutes) || minutes < 1 || minutes > max) {
    return null;
  }
  return minutes;
}

/** 90 → "1h 30m", 45 → "45m", 120 → "2h", 0 → "0m". */
export function formatMinutes(total: number): string {
  const n = Math.max(0, Math.round(total));
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (!h) return `${String(m)}m`;
  return m ? `${String(h)}h ${String(m)}m` : `${String(h)}h`;
}

/** Hours with one decimal for CSV and summaries: 90 → "1.5". */
export function hoursDecimal(total: number): string {
  return (Math.round((total / 60) * 100) / 100).toFixed(2);
}

/** Money for minutes at an hourly rate (minor units), rounded to the nearest minor unit. */
export function valueOf(minutes: number, hourlyMinor: number): number {
  return Math.round((minutes * hourlyMinor) / 60);
}

/** ISO date (YYYY-MM-DD) helpers in UTC, so a date string never shifts with the server's zone. */
function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}
export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = (toDate(iso).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(iso, -dow);
}
export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
export function isIsoDate(s: unknown): s is string {
  return (
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toDate(s).getTime())
  );
}
/** Today's date in a time zone, as YYYY-MM-DD. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
