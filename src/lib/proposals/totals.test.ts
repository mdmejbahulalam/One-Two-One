import { describe, expect, it } from 'vitest';
import { lineAmount, proposalTotals, quantityThousandths } from './totals';

describe('lineAmount', () => {
  it('multiplies quantity by unit price in minor units', () => {
    expect(lineAmount('3', 25_000)).toBe(75_000);
    expect(lineAmount(1, 0)).toBe(0);
  });
  it('rounds half up like the database', () => {
    expect(lineAmount('2.5', 1999)).toBe(4998); // 4997.5 → 4998
    expect(lineAmount('0.333', 100)).toBe(33); // 33.3 → 33
    expect(lineAmount('0.335', 100)).toBe(34); // 33.5 → 34
  });
  it('has no float error', () => {
    expect(lineAmount('0.1', 30)).toBe(3);
    expect(lineAmount('1.005', 1000)).toBe(1005);
  });
  it('rejects bad input', () => {
    expect(() => quantityThousandths('0')).toThrow();
    expect(() => quantityThousandths('1.2345')).toThrow();
    expect(() => quantityThousandths('-1')).toThrow();
    expect(() => lineAmount('1', 1.5)).toThrow();
    expect(() => lineAmount('999999999', Number.MAX_SAFE_INTEGER)).toThrow();
  });
});

describe('proposalTotals', () => {
  it('splits one-time and recurring and sums everything', () => {
    const t = proposalTotals([
      { kind: 'one_time', interval: null, quantity: '1', unit_price_minor: 50_000 },
      { kind: 'recurring', interval: 'monthly', quantity: '1', unit_price_minor: 250_000 },
      { kind: 'recurring', interval: 'yearly', quantity: '2', unit_price_minor: 10_000 },
    ]);
    expect(t).toEqual({
      oneTime: 50_000,
      recurring: { monthly: 250_000, quarterly: 0, yearly: 20_000 },
      subtotal: 320_000,
    });
  });
  it('is zero for no lines', () => {
    expect(proposalTotals([]).subtotal).toBe(0);
  });
});
