import { z } from 'zod';

/** "2026-03" → first and last day of that month. */
export function monthPeriod(month: string): { start: string; end: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) return null;
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const mm = String(mon).padStart(2, '0');
  return { start: `${m[1]}-${mm}-01`, end: `${m[1]}-${mm}-${String(last).padStart(2, '0')}` };
}

/** The month before the one containing `today` (YYYY-MM-DD), as YYYY-MM. */
export function previousMonth(today: string): string {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return m === 1 ? `${String(y - 1)}-12` : `${String(y)}-${String(m - 1).padStart(2, '0')}`;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = z.string().regex(DATE);
const count = z.number().int().nonnegative().catch(0);

/** The snapshot written by app.report_data(); parsed defensively so old shapes still render. */
export const reportDataSchema = z.object({
  tasks_done: z
    .object({
      count,
      items: z.array(z.object({ title: z.string(), project: z.string(), date })).catch([]),
    })
    .catch({ count: 0, items: [] }),
  deliverables: z
    .object({
      shared: count,
      approved: z.array(z.object({ title: z.string(), date })).catch([]),
    })
    .catch({ shared: 0, approved: [] }),
  change_requests: z
    .object({ opened: count, approved: count, rejected: count })
    .catch({ opened: 0, approved: 0, rejected: 0 }),
  time: z
    .object({
      minutes: count,
      projects: z.array(z.object({ project: z.string(), minutes: count })).catch([]),
    })
    .catch({ minutes: 0, projects: [] }),
  invoices: z
    .object({
      issued: z
        .array(
          z.object({
            number: z.string(),
            date,
            total_minor: z.number().int(),
            currency: z.string(),
            status: z.string(),
          }),
        )
        .catch([]),
      paid: z.array(z.object({ currency: z.string(), amount_minor: z.number().int() })).catch([]),
    })
    .catch({ issued: [], paid: [] }),
  upcoming: z.array(z.object({ title: z.string(), project: z.string(), due: date })).catch([]),
});
export type ReportData = z.infer<typeof reportDataSchema>;

export function parseReportData(value: unknown): ReportData {
  return reportDataSchema.parse(value ?? {});
}

export const REPORT_STATUS_LABELS = { draft: 'Draft', sent: 'Sent' } as const;

/** "1 Mar 2026 – 31 Mar 2026" from ISO dates, without time-zone shifts. */
export function formatPeriod(start: string, end: string): string {
  const f = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return start === end ? f(start) : `${f(start)} – ${f(end)}`;
}

/** New-report form: a month, or custom dates. */
export const reportPeriodSchema = z
  .object({
    mode: z.enum(['month', 'custom']),
    month: z.string().optional(),
    start: z.string().optional(),
    end: z.string().optional(),
  })
  .transform((v, ctx) => {
    if (v.mode === 'month') {
      const p = monthPeriod(v.month ?? '');
      if (!p) {
        ctx.addIssue({ code: 'custom', path: ['month'], message: 'Pick a month.' });
        return z.NEVER;
      }
      return p;
    }
    if (!DATE.test(v.start ?? '')) {
      ctx.addIssue({ code: 'custom', path: ['start'], message: 'Pick a start date.' });
      return z.NEVER;
    }
    if (!DATE.test(v.end ?? '')) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'Pick an end date.' });
      return z.NEVER;
    }
    const start = v.start as string;
    const end = v.end as string;
    if (end < start) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'The end must be on or after the start.',
      });
      return z.NEVER;
    }
    return { start, end };
  });

export const reportTextSchema = z.object({
  title: z.string().trim().min(1, 'Give the report a title.').max(200),
  summary: z.string().max(20_000, 'Keep the summary under 20,000 characters.'),
});
