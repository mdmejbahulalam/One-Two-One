import { z } from 'zod';
import {
  CLIENT_STATUSES,
  dateInputSchema,
  moneyInputSchema,
  websiteSchema,
} from '@/lib/validation/clients';

/** Columns the importer understands, in display order. */
export const IMPORT_FIELDS = [
  { key: 'name', label: 'Client name', required: true },
  { key: 'website', label: 'Website', required: false },
  { key: 'industry', label: 'Industry', required: false },
  { key: 'status', label: 'Status', required: false },
  { key: 'renewal_date', label: 'Renewal date', required: false },
  { key: 'monthly_value', label: 'Monthly value', required: false },
  { key: 'contact_name', label: 'Contact name', required: false },
  { key: 'contact_email', label: 'Contact email', required: false },
  { key: 'contact_phone', label: 'Contact phone', required: false },
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number]['key'];

/** Mapping: import field → index of the CSV column it comes from (or null = not imported). */
export type ColumnMapping = Record<ImportField, number | null>;

const ALIASES: Record<ImportField, string[]> = {
  name: ['name', 'client', 'client name', 'company', 'company name', 'business', 'account'],
  website: ['website', 'url', 'site', 'domain', 'web'],
  industry: ['industry', 'sector', 'niche', 'vertical'],
  status: ['status', 'stage'],
  renewal_date: ['renewal', 'renewal date', 'renews', 'contract end', 'end date'],
  monthly_value: ['mrr', 'monthly value', 'retainer', 'monthly', 'value', 'fee'],
  contact_name: ['contact', 'contact name', 'decision maker', 'full name', 'person'],
  contact_email: ['email', 'contact email', 'e-mail', 'mail'],
  contact_phone: ['phone', 'contact phone', 'telephone', 'mobile', 'tel'],
};

const norm = (h: string) =>
  h
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Guesses the mapping from header names; each CSV column is used at most once. */
export function autoMap(headers: readonly string[]): ColumnMapping {
  const used = new Set<number>();
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, null])) as ColumnMapping;
  for (const field of IMPORT_FIELDS) {
    const index = headers.findIndex((h, i) => !used.has(i) && ALIASES[field.key].includes(norm(h)));
    if (index !== -1) {
      mapping[field.key] = index;
      used.add(index);
    }
  }
  return mapping;
}

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${String(max)} characters or fewer`)
    .transform((v) => (v === '' ? null : v));

/** One CSV row after mapping. Messages are written for the preview table. */
export const importRowSchema = (currency: string) =>
  z
    .object({
      name: z.string().trim().min(1, 'Client name is required').max(200, 'Client name is too long'),
      website: websiteSchema,
      industry: optional(120),
      status: z
        .string()
        .trim()
        .toLowerCase()
        .transform((v, ctx) => {
          if (v === '') return 'lead' as const;
          const match = CLIENT_STATUSES.find((s) => s === v);
          if (!match) {
            ctx.addIssue({
              code: 'custom',
              message: `Status must be one of: ${CLIENT_STATUSES.join(', ')}`,
            });
            return z.NEVER;
          }
          return match;
        }),
      renewal_date: dateInputSchema,
      monthly_value: moneyInputSchema(currency),
      contact_name: optional(200),
      contact_email: z
        .string()
        .trim()
        .toLowerCase()
        .transform((v, ctx) => {
          if (v === '') return null;
          if (!z.email().safeParse(v).success) {
            ctx.addIssue({ code: 'custom', message: 'Contact email is not valid' });
            return z.NEVER;
          }
          return v;
        }),
      contact_phone: optional(50),
    })
    .refine((r) => !r.contact_email || r.contact_name, {
      error: 'A contact email needs a contact name',
      path: ['contact_name'],
    });
export type ImportRow = z.output<ReturnType<typeof importRowSchema>>;

export interface RowError {
  /** 1-based data row number (header excluded), as shown to the user. */
  row: number;
  messages: string[];
}

export interface ValidationResult {
  valid: { row: number; data: ImportRow }[];
  errors: RowError[];
}

/** Applies the mapping to raw rows and validates each one. Blank lines are ignored. */
export function validateRows(
  rows: readonly (readonly string[])[],
  mapping: ColumnMapping,
  currency: string,
): ValidationResult {
  const schema = importRowSchema(currency);
  const result: ValidationResult = { valid: [], errors: [] };
  rows.forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return;
    const raw = Object.fromEntries(
      IMPORT_FIELDS.map((f) => {
        const index = mapping[f.key];
        return [f.key, index === null ? '' : (cells[index] ?? '')];
      }),
    );
    const parsed = schema.safeParse(raw);
    if (parsed.success) result.valid.push({ row: i + 1, data: parsed.data });
    else result.errors.push({ row: i + 1, messages: parsed.error.issues.map((e) => e.message) });
  });
  return result;
}

/** The shape the import_clients RPC takes. */
export function toRpcRow(r: ImportRow) {
  return {
    name: r.name,
    website: r.website ?? '',
    industry: r.industry ?? '',
    status: r.status,
    renewal_date: r.renewal_date ?? '',
    monthly_value_minor: r.monthly_value,
    contact_name: r.contact_name ?? '',
    contact_email: r.contact_email ?? '',
    contact_phone: r.contact_phone ?? '',
  };
}

/**
 * Neutralises spreadsheet formulas in exported cells (CSV injection): values starting with
 * = + - @ tab or CR get a leading apostrophe, as OWASP recommends.
 */
export function csvSafe(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
