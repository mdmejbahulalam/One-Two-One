import { describe, expect, it, vi } from 'vitest';
import { MemoryRateLimiter } from './memory';
import { UpstashRateLimiter } from './upstash';

describe('MemoryRateLimiter', () => {
  it('allows max hits per window, then blocks until the window slides', async () => {
    let now = 0;
    const rl = new MemoryRateLimiter(() => now);
    const rule = { max: 2, windowSec: 60 };
    expect((await rl.limit('k', rule)).success).toBe(true);
    expect((await rl.limit('k', rule)).remaining).toBe(0);
    expect((await rl.limit('k', rule)).success).toBe(false);
    expect((await rl.limit('other', rule)).success).toBe(true);
    now = 61_000;
    expect((await rl.limit('k', rule)).success).toBe(true);
  });
});

describe('UpstashRateLimiter', () => {
  it('increments a windowed key and compares with the limit', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ result: 6 }, { result: 1 }]), { status: 200 }),
      ),
    );
    const out = await new UpstashRateLimiter('https://redis.example/', 'tok', fetchMock).limit(
      'signIn:1.2.3.4',
      {
        max: 5,
        windowSec: 60,
      },
    );
    expect(out.success).toBe(false);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://redis.example/pipeline');
    const commands = JSON.parse(init.body as string) as string[][];
    expect(commands[0]?.[0]).toBe('INCR');
    expect(commands[1]).toEqual(['EXPIRE', commands[0]?.[1], '60', 'NX']);
  });
});
