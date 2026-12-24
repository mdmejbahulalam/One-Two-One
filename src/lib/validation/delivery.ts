import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '@/lib/projects/schedule';
import { MAX_ESTIMATE_MINUTES, parseDuration } from '@/lib/time/duration';
import { dateInputSchema, moneyInputSchema } from './clients';

export const PROJECT_STATUSES = ['planned', 'active', 'on_hold', 'completed', 'cancelled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Planned',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
} as const;

export const DELIVERABLE_STATUS_LABELS = {
  draft: 'Draft',
  qc_pending: 'Waiting for QC',
  qc_passed: 'QC passed',
  shared: 'Shared with client',
  approved: 'Approved',
  changes_requested: 'Changes requested',
} as const;
export type DeliverableStatus = keyof typeof DELIVERABLE_STATUS_LABELS;

const optionalUuid = z
  .union([z.uuid(), z.literal(''), z.null()])
  .transform((v) => v || null)
  .default(null);

export const newProjectSchema = z.strictObject({
  client_id: z.uuid({ error: 'Choose a client.' }),
  name: z.string().trim().min(1, 'Name the project.').max(200),
  template_id: optionalUuid,
  start_date: dateInputSchema.refine((v) => v !== null, { error: 'Choose a start date.' }),
});

export const projectSchema = (currency: string) =>
  z
    .strictObject({
      name: z.string().trim().min(1, 'Name the project.').max(200),
      description: z.string().trim().max(5000).default(''),
      status: z.enum(PROJECT_STATUSES),
      start_date: dateInputSchema,
      end_date: dateInputSchema,
      budget: moneyInputSchema(currency)
        .optional()
        .transform((v) => (v ? v : null)),
    })
    .refine((p) => !p.start_date || !p.end_date || p.end_date >= p.start_date, {
      error: 'The end date must be on or after the start date.',
      path: ['end_date'],
    });

export const milestoneSchema = z.strictObject({
  title: z.string().trim().min(1, 'Give the milestone a title.').max(300),
  due_date: dateInputSchema,
  visibility: z.enum(['internal', 'client']).default('client'),
});

export const newTaskSchema = z.strictObject({
  title: z.string().trim().min(1, 'Give the task a title.').max(300),
  milestone_id: optionalUuid,
});

/** Inline edits from the list view or task page: any subset of fields. */
export const taskPatchSchema = z
  .strictObject({
    title: z.string().trim().min(1, 'Give the task a title.').max(300),
    description: z.string().max(20_000),
    status: z.enum(TASK_STATUSES),
    priority: z.enum(TASK_PRIORITIES),
    assignee_id: optionalUuid,
    due_date: dateInputSchema,
    visibility: z.enum(['internal', 'client']),
    milestone_id: optionalUuid,
    /** "6h", "1h 30m" or empty to clear. */
    estimate_minutes: z.string().transform((s, c) => {
      if (!s.trim()) return null;
      const m = parseDuration(s, MAX_ESTIMATE_MINUTES);
      if (m === null) {
        c.addIssue({ code: 'custom', message: 'Use a duration like 6h or 1h 30m (up to 999h).' });
        return z.NEVER;
      }
      return m;
    }),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, { error: 'Nothing to change.' });

export const checklistSchema = z
  .array(
    z.strictObject({
      id: z.string().min(1).max(64),
      title: z.string().trim().min(1, 'Name the item.').max(300),
      done: z.boolean(),
    }),
  )
  .max(100, 'At most 100 checklist items.');

export const commentSchema = z.strictObject({
  body: z.string().trim().min(1, 'Write a comment.').max(20_000),
  visibility: z.enum(['internal', 'client']).default('internal'),
});

export const deliverableSchema = z.strictObject({
  title: z.string().trim().min(1, 'Name the deliverable.').max(300),
  description: z.string().trim().max(5000).default(''),
  url: z
    .union([
      z.url({ protocol: /^https?$/, error: 'Use a link starting with https://' }),
      z.literal(''),
    ])
    .transform((v) => v || null)
    .default(null),
  task_id: optionalUuid,
});

export const reviewSchema = z.strictObject({
  decision: z.enum(['pass', 'fail']),
  notes: z.string().trim().max(5000).default(''),
});
