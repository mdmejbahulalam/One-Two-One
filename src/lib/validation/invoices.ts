import { z } from 'zod';
import { percentToBps } from '@/lib/invoices/rules';
import { lineAmount, quantityThousandths } from '@/lib/proposals/totals';
import { dateInputSchema, moneyInputSchema } from './clients';

export const NET_DAYS_PRESETS = [7, 14, 30] as const;

export const PAYMENT_METHOD_LABELS = {
  bank: 'Bank transfer',
  manual: 'Cash or cheque',
  other: 'Other',
  stripe: 'Card (Stripe)',
} as const;

const quantity = z
  .string()
  .trim()
  .refine(
    (v) => {
      try {
        quantityThousandths(v);
        return true;
      } catch {
        return false;
      }
    },
    { error: 'Use a quantity above 0 with up to 3 decimals.' },
  );

/** One invoice line as typed in the editor. */
export const invoiceItemSchema = (currency: string) =>
  z
    .object({
      description: z.string().trim().min(1, 'Describe the line.').max(500),
      quantity,
      unit_price: moneyInputSchema(currency),
      change_request_id: z.uuid().nullable().optional(),
    })
    .transform((i, ctx) => {
      try {
        return {
          change_request_id: i.change_request_id ?? null,
          description: i.description,
          quantity: Number(i.quantity),
          unit_price_minor: i.unit_price,
          amount_minor: lineAmount(i.quantity, i.unit_price),
        };
      } catch {
        ctx.addIssue({ code: 'custom', message: 'That amount is too large.' });
        return z.NEVER;
      }
    });

const taxPercent = z
  .string()
  .trim()
  .transform((v, ctx) => {
    try {
      return percentToBps(v === '' ? '0' : v);
    } catch (e) {
      ctx.addIssue({
        code: 'custom',
        message: e instanceof Error ? e.message : 'Invalid tax rate.',
      });
      return z.NEVER;
    }
  });

const requiredDate = dateInputSchema.refine((v) => v !== null, { error: 'Choose a date.' });

export const invoiceSchema = (currency: string) =>
  z
    .object({
      issue_date: requiredDate,
      due_date: requiredDate,
      tax_rate: taxPercent,
      notes: z.string().trim().max(5000).default(''),
      items: z.array(invoiceItemSchema(currency)).max(100, 'At most 100 lines.'),
    })
    .refine((v) => !v.issue_date || !v.due_date || v.due_date >= v.issue_date, {
      path: ['due_date'],
      error: 'The due date cannot be before the issue date.',
    });
export type InvoiceInput = z.infer<ReturnType<typeof invoiceSchema>>;

/** Where a new invoice starts from. */
export const newInvoiceSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('blank'), client_id: z.uuid({ error: 'Choose a client.' }) }),
  z.object({ source: z.literal('proposal'), proposal_id: z.uuid({ error: 'Choose a proposal.' }) }),
  z.object({
    source: z.literal('changes'),
    client_id: z.uuid({ error: 'Choose a client.' }),
  }),
]);

export const paymentSchema = (currency: string) =>
  z.object({
    amount: moneyInputSchema(currency).refine((v) => v > 0, {
      error: 'Enter the amount received.',
    }),
    paid_on: requiredDate,
    method: z.enum(['bank', 'manual', 'other']),
    reference: z.string().trim().max(200).default(''),
  });

export const scheduleSchema = (currency: string) =>
  z
    .object({
      client_id: z.uuid({ error: 'Choose a client.' }),
      interval: z.enum(['monthly', 'quarterly', 'yearly']),
      next_run_date: requiredDate,
      end_date: dateInputSchema,
      net_days: z.coerce.number().int().min(0).max(365),
      auto_send: z
        .literal('on')
        .optional()
        .transform((v) => v === 'on'),
      description: z.string().trim().min(1, 'Describe what is billed.').max(500),
      amount: moneyInputSchema(currency).refine((v) => v > 0, { error: 'Enter the amount.' }),
    })
    .refine((v) => !v.end_date || !v.next_run_date || v.end_date >= v.next_run_date, {
      path: ['end_date'],
      error: 'The end date cannot be before the first invoice.',
    });

export const reminderDaysSchema = z.object({
  days: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return [];
      const parts = v.split(/[\s,]+/).filter(Boolean);
      const nums = parts.map(Number);
      if (nums.some((n) => !Number.isInteger(n) || n < -30 || n > 60)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Use whole days between -30 and 60, e.g. -3, 0, 7.',
        });
        return z.NEVER;
      }
      const unique = [...new Set(nums)].sort((a, b) => a - b);
      if (unique.length > 6) {
        ctx.addIssue({ code: 'custom', message: 'At most 6 reminders.' });
        return z.NEVER;
      }
      return unique;
    }),
});
