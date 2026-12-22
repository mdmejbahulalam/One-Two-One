import { describe, expect, it } from 'vitest';
import { PLANS, isPlanId, withinLimit } from './plans';
import { isAllowedMime, safeFileName, storagePath } from './files';
import { RATE_LIMITS } from './limits';

describe('plans', () => {
  it('has no invented prices', () => {
    for (const plan of Object.values(PLANS)) expect(plan.priceMonthly).toBeNull();
  });
  it('checks plan ids and limits', () => {
    expect(isPlanId('pro')).toBe(true);
    expect(isPlanId('enterprise')).toBe(false);
    expect(withinLimit(3, 2)).toBe(true);
    expect(withinLimit(3, 3)).toBe(false);
    expect(withinLimit(null, 10_000)).toBe(true);
  });
});

describe('files', () => {
  it('allows only listed mime types', () => {
    expect(isAllowedMime('application/pdf')).toBe(true);
    expect(isAllowedMime('image/svg+xml')).toBe(false);
    expect(isAllowedMime('toString')).toBe(false);
  });
  it('makes safe names and paths', () => {
    expect(safeFileName('../../etc/Passwd Report (1).PDF')).toBe('passwd-report-1-.pdf');
    expect(safeFileName('')).toBe('file');
    expect(storagePath('w', 'c', 'f', 'a b.png')).toBe('w/c/f-a-b.png');
  });
});

describe('limits', () => {
  it('matches spec §9', () => {
    expect(RATE_LIMITS.signIn).toEqual({ max: 5, windowSec: 60 });
    expect(RATE_LIMITS.csvImport).toEqual({ max: 5, windowSec: 3600 });
  });
});
