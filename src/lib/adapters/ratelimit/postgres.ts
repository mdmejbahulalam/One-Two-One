import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import type { RateLimiter, RateLimitResult, RateLimitRule } from './types';

/**
 * Sliding-window limiter on public.rate_limit_hits. It is given a service-role client
 * because the table is server-only (no RLS policies, no user grants): letting browsers
 * write it would let anyone exhaust someone else's sign-in budget. It never reads or
 * writes tenant data.
 */
export class PostgresRateLimiter implements RateLimiter {
  constructor(private readonly db: SupabaseClient<Database>) {}

  async limit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
    const since = new Date(Date.now() - rule.windowSec * 1000);
    const { count, error } = await this.db
      .from('rate_limit_hits')
      .select('id', { count: 'exact', head: true })
      .eq('key', key)
      .gte('hit_at', since.toISOString());
    if (error) throw error;
    const used = count ?? 0;
    const resetAt = new Date(Date.now() + rule.windowSec * 1000);
    if (used >= rule.max) return { success: false, remaining: 0, resetAt };
    const insert = await this.db.from('rate_limit_hits').insert({ key });
    if (insert.error) throw insert.error;
    return { success: true, remaining: rule.max - used - 1, resetAt };
  }
}
