import { z } from 'zod';

/**
 * Intake field types (spec §11). There is deliberately no password/secret type (§9):
 * clients must never be asked for credentials in a form.
 */
export const FIELD_TYPES = [
  'text',
  'long_text',
  'email',
  'url',
  'number',
  'date',
  'single_select',
  'multi_select',
  'checkbox',
  'file_upload',
  'section_header',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Short text',
  long_text: 'Long text',
  email: 'Email',
  url: 'Website / URL',
  number: 'Number',
  date: 'Date',
  single_select: 'Single choice',
  multi_select: 'Multiple choice',
  checkbox: 'Checkbox',
  file_upload: 'File upload',
  section_header: 'Section header',
};

export const HAS_OPTIONS: readonly FieldType[] = ['single_select', 'multi_select'];

export const formFieldSchema = z
  .strictObject({
    type: z.enum(FIELD_TYPES, { error: 'Pick a field type.' }),
    label: z.string().trim().min(1, 'Every field needs a label.').max(300),
    help_text: z.string().trim().max(1000).default(''),
    required: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
  })
  .superRefine((f, ctx) => {
    if (HAS_OPTIONS.includes(f.type)) {
      if (f.options.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: `"${f.label}" needs at least 2 choices.`,
        });
      }
      if (new Set(f.options.map((o) => o.toLowerCase())).size !== f.options.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: `"${f.label}" has duplicate choices.`,
        });
      }
    }
  })
  .transform((f) => ({
    ...f,
    required: f.type === 'section_header' ? false : f.required,
    options: HAS_OPTIONS.includes(f.type) ? f.options : [],
  }));
export type FormFieldInput = z.input<typeof formFieldSchema>;

export const formFieldsSchema = z
  .array(formFieldSchema)
  .min(1, 'Add at least one field.')
  .max(100, 'A form can have up to 100 fields.')
  .refine((fields) => fields.some((f) => f.type !== 'section_header'), {
    error: 'Add at least one question.',
  });

export const formMetaSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name the form.').max(200),
  description: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => v || null),
});

export const checklistTemplateSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name the checklist.').max(200),
  items: z
    .array(
      z.strictObject({
        title: z.string().trim().min(1, 'Every item needs a title.').max(300),
        required: z.boolean().default(true),
        offset_days: z.number().int().min(0).max(365).nullable().default(null),
      }),
    )
    .min(1, 'Add at least one item.')
    .max(100),
});
export type ChecklistTemplateInput = z.input<typeof checklistTemplateSchema>;
