import { describe, expect, it } from 'vitest';
import { brandColorSchema, createWorkspaceSchema, slugSchema, slugify } from './workspace';

describe('workspace validation', () => {
  it('slugifies names', () => {
    expect(slugify('Northwind Digital!')).toBe('northwind-digital');
    expect(slugify('  Café   Crème  ')).toBe('cafe-creme');
    expect(slugify('a'.repeat(60))).toHaveLength(48);
  });

  it('enforces the slug rules and reserved words', () => {
    expect(slugSchema.safeParse('northwind').success).toBe(true);
    expect(slugSchema.safeParse('ab').success).toBe(false);
    expect(slugSchema.safeParse('-bad').success).toBe(false);
    expect(slugSchema.safeParse('admin').success).toBe(false);
  });

  it('validates time zone and currency', () => {
    const base = { name: 'Acme', slug: 'acme', timezone: 'Europe/London', currency: 'GBP' };
    expect(createWorkspaceSchema.safeParse(base).success).toBe(true);
    expect(createWorkspaceSchema.safeParse({ ...base, timezone: 'Mars/Base' }).success).toBe(false);
    expect(createWorkspaceSchema.safeParse({ ...base, currency: 'XYZ' }).success).toBe(false);
  });

  it('normalises brand colour (empty clears it)', () => {
    expect(brandColorSchema.parse('#6E56CF')).toBe('#6e56cf');
    expect(brandColorSchema.parse('')).toBeNull();
    expect(brandColorSchema.safeParse('purple').success).toBe(false);
  });
});
