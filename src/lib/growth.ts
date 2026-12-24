import { z } from 'zod';

/** Net Promoter Score from 0–10 answers: % promoters (9–10) minus % detractors (0–6). */
export function nps(scores: readonly number[]): {
  score: number | null;
  promoters: number;
  passives: number;
  detractors: number;
} {
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  const passives = scores.length - promoters - detractors;
  const score = scores.length ? Math.round(((promoters - detractors) / scores.length) * 100) : null;
  return { score, promoters, passives, detractors };
}

export const REFERRAL_STATUSES = ['new', 'contacted', 'won', 'lost'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];
export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  won: 'Won',
  lost: 'Lost',
};

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((s) => (s === '' ? null : s));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.');

/** Renewed needs the next date; the monthly value is optional (blank keeps the current one). */
export const renewalSchema = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.literal('renewed'),
    new_date: isoDate,
    new_value: optionalText(20, 'Enter an amount.'),
    note: z.string().trim().max(2000, 'Keep the note under 2,000 characters.').default(''),
  }),
  z.object({
    outcome: z.literal('ended'),
    note: z.string().trim().max(2000, 'Keep the note under 2,000 characters.').default(''),
  }),
]);

export const DEFAULT_FEEDBACK_QUESTION =
  'How likely are you to recommend us to a friend or colleague?';

export const feedbackAskSchema = z.object({
  client_id: z.uuid('Pick a client.'),
  question: z
    .string()
    .trim()
    .min(1, 'Write a question.')
    .max(300, 'Keep the question under 300 characters.'),
});

export const feedbackAnswerSchema = z.object({
  score: z.coerce
    .number({ error: 'Pick a score from 0 to 10.' })
    .int('Pick a score from 0 to 10.')
    .min(0, 'Pick a score from 0 to 10.')
    .max(10, 'Pick a score from 0 to 10.'),
  comment: optionalText(5000, 'Keep the comment under 5,000 characters.'),
});

export const referralSchema = z.object({
  referred_name: z
    .string()
    .trim()
    .min(1, 'Enter their name.')
    .max(200, 'Keep the name under 200 characters.'),
  referred_email: z
    .string()
    .trim()
    .max(320, 'Enter a shorter email.')
    .transform((s) => (s === '' ? null : s))
    .pipe(z.email('Enter a valid email.').nullable()),
  referred_company: optionalText(200, 'Keep the company under 200 characters.'),
  note: z.string().trim().max(2000, 'Keep the note under 2,000 characters.').default(''),
});
