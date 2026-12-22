import type { RateLimiter, RateLimitResult, RateLimitRule } from './types';

/** In-process sliding window, used by unit tests. Not shared between server instances. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  limit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((h) => h > t - rule.windowSec * 1000);
    const resetAt = new Date((recent[0] ?? t) + rule.windowSec * 1000);
    if (recent.length >= rule.max) {
      this.hits.set(key, recent);
      return Promise.resolve({ success: false, remaining: 0, resetAt });
    }
    recent.push(t);
    this.hits.set(key, recent);
    return Promise.resolve({ success: true, remaining: rule.max - recent.length, resetAt });
  }
}
