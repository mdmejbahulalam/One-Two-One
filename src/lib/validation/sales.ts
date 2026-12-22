import { z } from 'zod';
import { lineAmount, quantityThousandths } from '@/lib/proposals/totals';
import { dateInputSchema, moneyInputSchema } from './clients';

export const PROPOSAL_STATUSES = [
  'draft',
  'sent',
  'viewed',
  'accepted',
  'declined',
  'expired',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  viewed: 'Viewed',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
};

export const CONTRACT_STATUS_LABELS = {
  draft: 'Draft',
  sent: 'Waiting for signature',
  signed: 'Signed',
  void: 'Void',
} as const;

export const INTERVAL_LABELS = {
  monthly: 'per month',
  quarterly: 'per quarter',
  yearly: 'per year',
} as const;

/** The Markdown sections every proposal (and template) has, in display order. */
export const SECTIONS = [
  { key: 'summary_md', label: 'Summary' },
  { key: 'scope_md', label: 'Scope' },
  { key: 'exclusions_md', label: 'Exclusions' },
  { key: 'timeline_md', label: 'Timeline' },
  { key: 'terms_md', label: 'Terms' },
] as const;
export type SectionKey = (typeof SECTIONS)[number]['key'];

const markdown = z.string().max(20_000, 'Keep each section under 20,000 characters.').default('');

const sectionsShape = {
  summary_md: markdown,
  scope_md: markdown,
  exclusions_md: markdown,
  timeline_md: markdown,
  terms_md: markdown,
};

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

/** One fee line as typed in the editor (unit price as a decimal in the workspace currency). */
export const itemSchema = (currency: string) =>
  z
    .strictObject({
      description: z.string().trim().min(1, 'Describe the fee.').max(500),
      kind: z.enum(['one_time', 'recurring']),
      interval: z.enum(['monthly', 'quarterly', 'yearly']).nullable().default(null),
      quantity,
      unit_price: moneyInputSchema(currency),
    })
    .transform((i, ctx) => {
      const interval = i.kind === 'recurring' ? (i.interval ?? 'monthly') : null;
      try {
        return {
          description: i.description,
          kind: i.kind,
          interval,
          quantity: i.quantity,
          unit_price_minor: i.unit_price,
          amount_minor: lineAmount(i.quantity, i.unit_price),
        };
      } catch {
        ctx.addIssue({ code: 'custom', message: 'That amount is too large.' });
        return z.NEVER;
      }
    });

export const proposalSchema = (currency: string) =>
  z.strictObject({
    title: z.string().trim().min(1, 'Give the proposal a title.').max(300),
    ...sectionsShape,
    revision_limit: z.coerce.number().int().min(0, 'Use 0 or more.').max(50),
    valid_until: dateInputSchema,
    project_template_id: z
      .union([z.uuid(), z.literal('')])
      .transform((v) => v || null)
      .default(null),
    client_status_on_accept: z
      .enum(['', 'onboarding', 'active'])
      .transform((v) => v || null)
      .default(null),
    items: z.array(itemSchema(currency)).max(100, 'At most 100 fee lines.'),
  });
export type ProposalInput = z.infer<ReturnType<typeof proposalSchema>>;

export const proposalTemplateSchema = (currency: string) =>
  z.strictObject({
    name: z.string().trim().min(1, 'Name the template.').max(200),
    ...sectionsShape,
    revision_limit: z.coerce.number().int().min(0).max(50),
    items: z.array(itemSchema(currency)).max(100),
  });

/** Stored shape of proposal_templates.body (validated again whenever it is read). */
export const templateBodySchema = z.object({
  summary_md: z.string().default(''),
  scope_md: z.string().default(''),
  exclusions_md: z.string().default(''),
  timeline_md: z.string().default(''),
  terms_md: z.string().default(''),
  revision_limit: z.number().int().min(0).default(2),
  items: z
    .array(
      z.object({
        description: z.string(),
        kind: z.enum(['one_time', 'recurring']),
        interval: z.enum(['monthly', 'quarterly', 'yearly']).nullable().default(null),
        quantity: z.union([z.string(), z.number()]).transform(String),
        unit_price_minor: z.number().int().min(0),
      }),
    )
    .default([]),
});
export type TemplateBody = z.infer<typeof templateBodySchema>;

/** Old seed templates used `summary`/`exclusions` keys; read both. */
export function readTemplateBody(raw: unknown): TemplateBody {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (key: string) => {
    const v = obj[`${key}_md`] ?? obj[key];
    return typeof v === 'string' ? v : '';
  };
  const parsed = templateBodySchema.safeParse({
    summary_md: pick('summary'),
    scope_md: pick('scope'),
    exclusions_md: pick('exclusions'),
    timeline_md: pick('timeline'),
    terms_md: pick('terms'),
    revision_limit: typeof obj.revision_limit === 'number' ? obj.revision_limit : 2,
    items: Array.isArray(obj.items) ? obj.items : [],
  });
  return parsed.success ? parsed.data : templateBodySchema.parse({});
}

export const signSchema = z.strictObject({
  name: z.string().trim().min(2, 'Type your full name to sign.').max(200),
  consent: z.literal('on', { error: 'Please tick the consent box to sign.' }),
});
