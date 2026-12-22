import { describe, expect, it } from 'vitest';
import { checklistTemplateSchema, FIELD_TYPES, formFieldsSchema } from './onboarding';

describe('form fields', () => {
  it('has no secret/password field type (spec §9)', () => {
    expect(FIELD_TYPES as readonly string[]).not.toContain('secret');
    expect(FIELD_TYPES as readonly string[]).not.toContain('password');
    expect(formFieldsSchema.safeParse([{ type: 'secret', label: 'Password' }]).success).toBe(false);
  });

  it('normalises section headers and drops options on non-choice fields', () => {
    const out = formFieldsSchema.parse([
      { type: 'section_header', label: 'About', required: true, options: ['x'] },
      { type: 'text', label: 'Name', required: true, options: ['a', 'b'] },
    ]);
    expect(out[0]).toMatchObject({ required: false, options: [] });
    expect(out[1]).toMatchObject({ required: true, options: [] });
  });

  it('needs two distinct choices for select fields', () => {
    const one = formFieldsSchema.safeParse([
      { type: 'single_select', label: 'Plan', options: ['A'] },
    ]);
    expect(one.success).toBe(false);
    const dup = formFieldsSchema.safeParse([
      { type: 'multi_select', label: 'Goals', options: ['A', 'a'] },
    ]);
    expect(dup.success).toBe(false);
    expect(
      formFieldsSchema.safeParse([{ type: 'multi_select', label: 'Goals', options: ['A', 'B'] }])
        .success,
    ).toBe(true);
  });

  it('needs at least one question', () => {
    expect(formFieldsSchema.safeParse([]).success).toBe(false);
    expect(
      formFieldsSchema.safeParse([{ type: 'section_header', label: 'Only a header' }]).success,
    ).toBe(false);
  });
});

describe('checklist templates', () => {
  it('defaults items to required with no offset', () => {
    expect(
      checklistTemplateSchema.parse({ name: 'Kick-off', items: [{ title: 'Call' }] }).items[0],
    ).toEqual({
      title: 'Call',
      required: true,
      offset_days: null,
    });
  });
  it('limits offsets to a year', () => {
    expect(
      checklistTemplateSchema.safeParse({ name: 'X', items: [{ title: 'A', offset_days: 400 }] })
        .success,
    ).toBe(false);
  });
});
