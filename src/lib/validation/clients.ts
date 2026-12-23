import { z } from 'zod';
import { toMinorUnits } from '@/lib/money';

export const CLIENT_STATUSES = ['lead', 'onboarding', 'active', 'paused', 'ended'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  lead: 'Lead',
  onboarding: 'Onboarding',
  active: 'Active',
  paused: 'Paused',
  ended: 'Ended',
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** Accepts "acme.com" or "https://acme.com/"; stores an https URL. */
export const websiteSchema = z
  .string()
  .trim()
  .max(500)
  .transform((v, ctx) => {
    if (v === '') return null;
    const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    try {
      const url = new URL(withScheme);
      if (!url.hostname.includes('.')) throw new Error('no dot');
      return url.toString().replace(/\/$/, '');
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Enter a website like acme.com.' });
      return z.NEVER;
    }
  });

/** "1,250.50" → minor units in the given currency (125050 for USD, error for JPY). Empty → 0. */
export const moneyInputSchema = (currency: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return 0;
      try {
        if (!/^[\d,\s]{1,16}(\.\d+)?$/.test(v)) throw new RangeError('format');
        return toMinorUnits(v, currency);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Enter an amount like 1500 or 1500.50.' });
        return z.NEVER;
      }
    });

export const dateInputSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === '') return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
      ctx.addIssue({ code: 'custom', message: 'Enter a date as YYYY-MM-DD.' });
      return z.NEVER;
    }
    return v;
  });

export const clientSchema = (currency: string) =>
  z.strictObject({
    name: z.string().trim().min(1, 'Enter the client name.').max(200),
    website: websiteSchema.optional().transform((v) => v ?? null),
    industry: optionalText(120),
    status: z.enum(CLIENT_STATUSES).default('lead'),
    renewal_date: dateInputSchema.optional().transform((v) => v ?? null),
    monthly_value: moneyInputSchema(currency)
      .optional()
      .transform((v) => v ?? 0),
  });

export const contactSchema = z.strictObject({
  full_name: z.string().trim().min(1, 'Enter a name.').max(200),
  email: z
    .union([z.literal(''), z.email('Enter a valid email.').max(320)])
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null)),
  phone: optionalText(50),
  title: optionalText(120),
  /** Checkbox: receives invoices and payment reminders. */
  is_billing: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
});

export const activitySchema = z.strictObject({
  kind: z.enum(['note', 'call', 'meeting', 'email']),
  subject: optionalText(300),
  body: z.string().trim().min(1, 'Write something.').max(20000),
  occurred_at: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const t = Date.parse(v);
      if (Number.isNaN(t)) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid date and time.' });
        return z.NEVER;
      }
      return new Date(t).toISOString();
    }),
});

export const internalNoteSchema = z.strictObject({
  body: z.string().trim().min(1, 'Write a note.').max(20000),
});

export const tagNameSchema = z.string().trim().min(1).max(50);

export const RENEWAL_WINDOWS = [30, 60, 90] as const;

/** List filters from the URL (?q=&status=&tag=&assignee=&renewal=). Bad values are ignored. */
export const clientFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(CLIENT_STATUSES).optional().catch(undefined),
  tag: z.uuid().optional().catch(undefined),
  assignee: z.uuid().optional().catch(undefined),
  renewal: z.coerce
    .number()
    .refine((n) => (RENEWAL_WINDOWS as readonly number[]).includes(n))
    .optional()
    .catch(undefined),
});
export type ClientFilters = z.output<typeof clientFiltersSchema>;

/**
 * Makes free text safe to embed in a PostgREST `or=(...)` filter: keeps letters, digits,
 * spaces, dots, @ and dashes only (commas, parentheses and `*` would change the filter).
 */
export function sanitizeSearch(q: string): string {
  return q
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s.@-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}
