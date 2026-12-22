import { describe, expect, it } from 'vitest';
import { parseClientIp } from './ip';

describe('parseClientIp', () => {
  it('uses the first forwarded hop, then x-real-ip', () => {
    expect(parseClientIp('203.0.113.7, 10.0.0.1', '10.0.0.2')).toBe('203.0.113.7');
    expect(parseClientIp(null, '2001:db8::1')).toBe('2001:db8::1');
    expect(parseClientIp(null, null)).toBeNull();
  });

  it('ignores values that are not IP literals', () => {
    expect(parseClientIp('<script>', null)).toBeNull();
    expect(parseClientIp('unknown', null)).toBeNull();
  });
});
