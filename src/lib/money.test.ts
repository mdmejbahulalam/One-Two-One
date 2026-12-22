import { describe, expect, it } from 'vitest';
import {
  assertCurrency,
  formatMoney,
  fromMinorUnits,
  minorUnitDigits,
  sumMinor,
  toMinorUnits,
} from './money';

describe('money', () => {
  it('validates currency codes', () => {
    expect(assertCurrency('usd')).toBe('USD');
    expect(() => assertCurrency('US')).toThrow(RangeError);
  });

  it('knows minor unit digits', () => {
    expect(minorUnitDigits('USD')).toBe(2);
    expect(minorUnitDigits('JPY')).toBe(0);
    expect(minorUnitDigits('BHD')).toBe(3);
  });

  it('parses decimal strings without float errors', () => {
    expect(toMinorUnits('0.1', 'USD') + toMinorUnits('0.2', 'USD')).toBe(30);
    expect(toMinorUnits('1,234.5', 'USD')).toBe(123450);
    expect(toMinorUnits('-3', 'USD')).toBe(-300);
    expect(toMinorUnits('500', 'JPY')).toBe(500);
    expect(() => toMinorUnits('1.234', 'USD')).toThrow(/decimal places/);
    expect(() => toMinorUnits('abc', 'USD')).toThrow(/Invalid amount/);
    expect(() => toMinorUnits('99999999999999999', 'USD')).toThrow(/safe integer/);
  });

  it('round-trips minor units to decimal strings', () => {
    expect(fromMinorUnits(123450, 'USD')).toBe('1234.50');
    expect(fromMinorUnits(5, 'USD')).toBe('0.05');
    expect(fromMinorUnits(-5, 'USD')).toBe('-0.05');
    expect(fromMinorUnits(500, 'JPY')).toBe('500');
    expect(() => fromMinorUnits(1.5, 'USD')).toThrow(RangeError);
  });

  it('formats for display', () => {
    expect(formatMoney(123450, 'USD')).toBe('$1,234.50');
    expect(formatMoney(-500, 'EUR', 'en-US')).toBe('-€5.00');
    expect(formatMoney(2500, 'USD', 'en-US', { signDisplay: 'always' })).toBe('+$25.00');
  });

  it('sums safely', () => {
    expect(sumMinor([100, 250, -50])).toBe(300);
    expect(sumMinor([])).toBe(0);
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
  });
});
