import type { RateLimiter, RateLimitResult, RateLimitRule } from './types';

/**
 * Fixed-window limiter on Upstash Redis via its REST pipeline API (INCR + EXPIRE NX),
 * so no Redis client dependency is needed.
 */
export class UpstashRateLimiter implements RateLimiter {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async limit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
    const windowStart = Math.floor(Date.now() / 1000 / rule.windowSec) * rule.windowSec;
    const redisKey = `rl:${key}:${windowStart}`;
    const res = await this.fetchImpl(`${this.url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, String(rule.windowSec), 'NX'],
      ]),
    });
    if (!res.ok) throw new Error(`Upstash responded with ${res.status}`);
    const body = (await res.json()) as { result?: unknown }[];
    const count = Number(body[0]?.result);
    if (!Number.isFinite(count)) throw new Error('Upstash returned no counter');
    const resetAt = new Date((windowStart + rule.windowSec) * 1000);
    return { success: count <= rule.max, remaining: Math.max(0, rule.max - count), resetAt };
  }
}
