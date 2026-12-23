/**
 * Environment parsing. The server parses process.env once at boot
 * (src/instrumentation.ts) and fails fast when a required secret is missing.
 */
import { z } from 'zod';

const url = z.url();
const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === '' ? undefined : v));

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: url,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
});

export const serverEnvSchema = publicEnvSchema
  .extend({
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
    EMAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
    RESEND_API_KEY: optionalString,
    EMAIL_FROM: z.string().min(3).default('One Two One <no-reply@example.com>'),
    PAYMENTS_PROVIDER: z.enum(['manual', 'stripe']).default('manual'),
    STRIPE_SECRET_KEY: optionalString,
    STRIPE_WEBHOOK_SECRET: optionalString,
    // Stripe Price ids for the SaaS plans (recurring monthly). Without one, that plan shows "Contact us".
    STRIPE_PRICE_PRO: optionalString,
    STRIPE_PRICE_AGENCY: optionalString,
    RATE_LIMIT_PROVIDER: z.enum(['postgres', 'upstash']).default('postgres'),
    UPSTASH_REDIS_REST_URL: optionalString,
    UPSTASH_REDIS_REST_TOKEN: optionalString,
    CRON_SECRET: z.string().min(32, 'CRON_SECRET must be at least 32 characters'),
    SENTRY_DSN: optionalString,
    // Shown on Billing ("Contact us") when a plan cannot be bought online.
    SUPPORT_EMAIL: z
      .email()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    // Development/E2E only: the console email adapter also appends messages to this file.
    EMAIL_CAPTURE_FILE: optionalString,
  })
  .superRefine((env, ctx) => {
    const need = (cond: boolean, key: keyof typeof env, why: string) => {
      if (cond && !env[key])
        ctx.addIssue({ code: 'custom', path: [key], message: `Required when ${why}` });
    };
    need(env.EMAIL_PROVIDER === 'resend', 'RESEND_API_KEY', 'EMAIL_PROVIDER=resend');
    if (env.EMAIL_CAPTURE_FILE && env.EMAIL_PROVIDER !== 'console')
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_CAPTURE_FILE'],
        message: 'Only allowed with EMAIL_PROVIDER=console',
      });
    need(env.PAYMENTS_PROVIDER === 'stripe', 'STRIPE_SECRET_KEY', 'PAYMENTS_PROVIDER=stripe');
    need(env.PAYMENTS_PROVIDER === 'stripe', 'STRIPE_WEBHOOK_SECRET', 'PAYMENTS_PROVIDER=stripe');
    need(
      env.RATE_LIMIT_PROVIDER === 'upstash',
      'UPSTASH_REDIS_REST_URL',
      'RATE_LIMIT_PROVIDER=upstash',
    );
    need(
      env.RATE_LIMIT_PROVIDER === 'upstash',
      'UPSTASH_REDIS_REST_TOKEN',
      'RATE_LIMIT_PROVIDER=upstash',
    );
  });

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'EnvError';
  }
}

function format(error: z.ZodError): string[] {
  // Never print values, only keys and reasons.
  return error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) throw new EnvError(format(result.error));
  return result.data;
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) throw new EnvError(format(result.error));
  return result.data;
}

let cachedServer: ServerEnv | undefined;

/** Server-side env, parsed once. Do not call from client components. */
export function serverEnv(): ServerEnv {
  cachedServer ??= parseServerEnv(process.env);
  return cachedServer;
}

/**
 * Public env for client and server. NEXT_PUBLIC_* values must be referenced
 * literally so Next.js can inline them into client bundles.
 */
export function publicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}
