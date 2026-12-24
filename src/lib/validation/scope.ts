import { z } from 'zod';
import { toMinorUnits } from '@/lib/money';

export const CHANGE_REQUEST_STATUS_LABELS = {
  open: 'Waiting for a decision',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
} as const;
export type ChangeRequestStatus = keyof typeof CHANGE_REQUEST_STATUS_LABELS;

/** Signed amount ("-250", "1,200.50"); empty means no fee change. */
export const signedMoneySchema = (currency: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return 0;
      try {
        if (!/^[-+]?[\d,\s]{1,16}(\.\d+)?$/.test(v)) throw new RangeError('format');
        return toMinorUnits(v.replace(/^\+/, ''), currency);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Enter an amount like 450, -200 or 99.50.' });
        return z.NEVER;
      }
    });

export const dayDeltaSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === '') return 0;
    const n = Number(v.replace(/^\+/, ''));
    if (!Number.isInteger(n) || Math.abs(n) > 3650) {
      ctx.addIssue({ code: 'custom', message: 'Enter whole days, like 7 or -3.' });
      return z.NEVER;
    }
    return n;
  });

const optionalUuid = z
  .union([z.literal(''), z.uuid()])
  .optional()
  .transform((v) => v || null);

/** Team form: fee and date impact, project/milestone, invoice on approval. */
export const changeRequestSchema = (currency: string) =>
  z.strictObject({
    title: z.string().trim().min(1, 'Give the change a short title.').max(300),
    description: z.string().trim().max(20_000).default(''),
    fee_delta: signedMoneySchema(currency).default(0),
    date_delta: dayDeltaSchema.default(0),
    project_id: optionalUuid,
    milestone_id: optionalUuid,
    invoice_on_approval: z
      .enum(['on', ''])
      .optional()
      .transform((v) => v === 'on'),
  });

/** Portal form: the client describes the change; the team prices it. */
export const portalChangeRequestSchema = z.strictObject({
  title: z.string().trim().min(1, 'Give the change a short title.').max(300),
  description: z.string().trim().min(1, 'Describe what you would like to change.').max(20_000),
  project_id: optionalUuid,
});

export const decisionSchema = z
  .strictObject({
    decision: z.enum(['approved', 'changes_requested', 'rejected']),
    comment: z.string().trim().max(5000).default(''),
    reason: z.string().trim().max(2000).default(''),
  })
  .refine((v) => v.decision !== 'changes_requested' || v.comment !== '', {
    path: ['comment'],
    error: 'Say what should change.',
  });

export const messageSchema = z.strictObject({
  body: z.string().trim().min(1, 'Write a message.').max(20_000),
  visibility: z.enum(['client', 'internal']).default('client'),
  project_id: optionalUuid,
  parent_id: optionalUuid,
});

/** Portal notification events a client can switch. Keys match notifications.event. */
export const PORTAL_NOTIFICATION_EVENTS = [
  { event: 'deliverable.shared', label: 'A deliverable is ready for review' },
  { event: 'message.posted', label: 'New message from the team' },
  { event: 'change_request.opened', label: 'The team proposes a change' },
  { event: 'file_request.created', label: 'The team asks for a file' },
  { event: 'invoice.sent', label: 'A new invoice is sent to you' },
  { event: 'report.sent', label: 'A new report is sent to you' },
  { event: 'feedback.requested', label: 'The team asks for your feedback' },
] as const;
export const NOTIFICATION_CHANNEL_LABELS = {
  email: 'Email and in the portal',
  in_app: 'In the portal only',
  off: 'Off',
} as const;
export const preferencesSchema = z.partialRecord(
  z.enum(PORTAL_NOTIFICATION_EVENTS.map((e) => e.event)),
  z.enum(['email', 'in_app', 'off']),
);
