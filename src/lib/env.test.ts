import { describe, expect, it } from 'vitest';
import { EnvError, parsePublicEnv, parseServerEnv } from './env';

const base = {
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-anon-key-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key-service-key-service',
  CRON_SECRET: 'x'.repeat(32),
};

describe('env', () => {
  it('parses a minimal valid env with defaults', () => {
    const env = parseServerEnv(base);
    expect(env.EMAIL_PROVIDER).toBe('console');
    expect(env.PAYMENTS_PROVIDER).toBe('manual');
    expect(env.RATE_LIMIT_PROVIDER).toBe('postgres');
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it('fails fast and names missing keys without printing values', () => {
    try {
      parseServerEnv({ ...base, SUPABASE_SERVICE_ROLE_KEY: undefined, CRON_SECRET: 'short' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const msg = (e as EnvError).message;
      expect(msg).toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(msg).toContain('CRON_SECRET');
      expect(msg).not.toContain('short');
    }
  });

  it('requires provider secrets only for the chosen provider', () => {
    expect(() => parseServerEnv({ ...base, EMAIL_PROVIDER: 'resend' })).toThrow(/RESEND_API_KEY/);
    expect(() =>
      parseServerEnv({ ...base, PAYMENTS_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'sk' }),
    ).toThrow(/STRIPE_WEBHOOK_SECRET/);
    expect(() => parseServerEnv({ ...base, RATE_LIMIT_PROVIDER: 'upstash' })).toThrow(
      /UPSTASH_REDIS_REST_URL/,
    );
    expect(
      parseServerEnv({ ...base, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_123' })
        .RESEND_API_KEY,
    ).toBe('re_123');
  });

  it('treats empty strings as unset', () => {
    expect(parseServerEnv({ ...base, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
  });

  it('parses public env', () => {
    expect(parsePublicEnv(base).NEXT_PUBLIC_SUPABASE_URL).toBe('http://127.0.0.1:54321');
    expect(() => parsePublicEnv({ ...base, NEXT_PUBLIC_APP_URL: 'not a url' })).toThrow(EnvError);
  });
});
