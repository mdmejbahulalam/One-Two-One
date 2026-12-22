/**
 * Money helpers. Amounts are integers in minor units (cents). Never floats.
 * DB columns are bigint `*_minor` + `currency char(3)`.
 */

export type MinorUnits = number;

const CURRENCY_RE = /^[A-Z]{3}$/;

export function assertCurrency(currency: string): string {
  const c = currency.toUpperCase();
  if (!CURRENCY_RE.test(c)) throw new RangeError(`Invalid currency code: ${currency}`);
  return c;
}

/** Number of minor-unit digits for a currency (USD 2, JPY 0, BHD 3). */
export function minorUnitDigits(currency: string): number {
  const c = assertCurrency(currency);
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

function assertSafeInteger(n: number, label: string): void {
  if (!Number.isSafeInteger(n)) throw new RangeError(`${label} must be a safe integer, got ${n}`);
}

/**
 * Parse a user-entered decimal string ("1,234.50", "-3", "0.5") into minor units
 * with string arithmetic so there are no float rounding errors. Rejects more decimals
 * than the currency allows.
 */
export function toMinorUnits(input: string, currency: string): MinorUnits {
  const digits = minorUnitDigits(currency);
  const cleaned = input.trim().replace(/[,\s]/g, '');
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!m) throw new RangeError(`Invalid amount: ${input}`);
  const [, sign, whole = '0', frac = ''] = m;
  if (frac.length > digits) {
    throw new RangeError(`Too many decimal places for ${currency}: ${input}`);
  }
  const minor = Number(whole + frac.padEnd(digits, '0'));
  assertSafeInteger(minor, 'Amount');
  return sign ? -minor : minor;
}

/** Plain decimal string for inputs ("1234.50"), no grouping, no symbol. */
export function fromMinorUnits(amountMinor: MinorUnits, currency: string): string {
  assertSafeInteger(amountMinor, 'amountMinor');
  const digits = minorUnitDigits(currency);
  const negative = amountMinor < 0;
  const abs = String(Math.abs(amountMinor)).padStart(digits + 1, '0');
  const whole = digits === 0 ? abs : abs.slice(0, -digits);
  const frac = digits === 0 ? '' : `.${abs.slice(-digits)}`;
  return `${negative ? '-' : ''}${whole}${frac}`;
}

/** Display string, e.g. formatMoney(123450, 'USD') → "$1,234.50". */
export function formatMoney(
  amountMinor: MinorUnits,
  currency: string,
  locale = 'en-US',
  options: { signDisplay?: 'auto' | 'always' | 'exceptZero' } = {},
): string {
  const c = assertCurrency(currency);
  const decimal = fromMinorUnits(amountMinor, c);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: c,
    signDisplay: options.signDisplay ?? 'auto',
  }).format(decimal as unknown as number); // Intl accepts decimal strings exactly.
}

export function sumMinor(values: readonly MinorUnits[]): MinorUnits {
  let total = 0;
  for (const v of values) {
    assertSafeInteger(v, 'value');
    total += v;
  }
  assertSafeInteger(total, 'total');
  return total;
}
