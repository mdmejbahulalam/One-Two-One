import { z } from 'zod';
import { CURRENCY_CODES } from '@/config/currencies';
import { isValidTimeZone } from '@/lib/dates';
import { isHexColor } from '@/lib/color';

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;

/** Slugs that would collide with routes or look official. */
const RESERVED_SLUGS = new Set([
  'app',
  'api',
  'admin',
  'portal',
  'settings',
  'new',
  'login',
  'signup',
  'www',
  'help',
  'support',
  'billing',
  'invite',
  'onboarding',
  'dev',
]);

/** "Northwind Digital!" → "northwind-digital". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

export const workspaceNameSchema = z.string().trim().min(1, 'Enter a name.').max(120);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(SLUG_PATTERN, '3–48 characters: lowercase letters, numbers and hyphens, not at the ends.')
  .refine((s) => !RESERVED_SLUGS.has(s), 'That address is reserved. Choose another.');

export const timezoneSchema = z.string().refine(isValidTimeZone, 'Choose a valid time zone.');
export const currencySchema = z.enum(CURRENCY_CODES, 'Choose a currency.');

export const createWorkspaceSchema = z.strictObject({
  name: workspaceNameSchema,
  slug: slugSchema,
  timezone: timezoneSchema,
  currency: currencySchema,
});

export const generalSettingsSchema = createWorkspaceSchema;

export const brandColorSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || isHexColor(v), 'Use a 6-digit hex colour like #6E56CF.')
  .transform((v) => (v === '' ? null : v.toLowerCase()));
