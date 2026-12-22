import 'server-only';
import { RATE_LIMITS, type RateLimitName } from '@/config/limits';
import { serverEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
// Service role: rate_limit_hits is server-only (see PostgresRateLimiter); no tenant data.
import { createAdminClient } from '@/lib/supabase/admin';
import { PostgresRateLimiter } from './postgres';
import type { RateLimiter } from './types';
import { UpstashRateLimiter } from './upstash';

export type { RateLimiter, RateLimitResult, RateLimitRule } from './types';

let limiter: RateLimiter | undefined;

/** The configured limiter (RATE_LIMIT_PROVIDER=postgres|upstash). */
export function rateLimiter(): RateLimiter {
  if (limiter) return limiter;
  const env = serverEnv();
  limiter =
    env.RATE_LIMIT_PROVIDER === 'upstash' &&
    env.UPSTASH_REDIS_REST_URL &&
    env.UPSTASH_REDIS_REST_TOKEN
      ? new UpstashRateLimiter(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN)
      : new PostgresRateLimiter(createAdminClient());
  return limiter;
}

/**
 * Applies a named limit (§9) to every key given (typically IP and user/email) and
 * throws RATE_LIMITED if any is exhausted.
 */
export async function enforceRateLimit(
  name: RateLimitName,
  keys: (string | null | undefined)[],
): Promise<void> {
  const rule = RATE_LIMITS[name];
  for (const key of keys) {
    if (!key) continue;
    const result = await rateLimiter().limit(`${name}:${key.toLowerCase()}`, rule);
    if (!result.success) throw new AppError('RATE_LIMITED');
  }
}
