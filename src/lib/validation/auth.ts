import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address.'));

export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(72, 'Use at most 72 characters.');

export const nextSchema = z.string().max(512).optional();

export const signInSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(72),
  next: nextSchema,
});

export const signUpSchema = z.strictObject({
  fullName: z.string().trim().min(1, 'Enter your name.').max(200),
  email: emailSchema,
  password: passwordSchema,
  next: nextSchema,
});

export const resetRequestSchema = z.strictObject({ email: emailSchema });

export const newPasswordSchema = z
  .strictObject({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    error: 'Passwords do not match.',
  });

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code.');
