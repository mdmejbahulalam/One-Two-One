import type { MinorUnits } from '@/lib/money';

export type ItemKind = 'one_time' | 'recurring';
export type RecurringInterval = 'monthly' | 'quarterly' | 'yearly';

export interface LineInput {
  kind: ItemKind;
  interval: RecurringInterval | null;
  quantity: string | number;
  unit_price_minor: MinorUnits;
}

/** Quantity in thousandths (numeric(12,3)): "2.5" → 2500. Throws on anything else. */
export function quantityThousandths(quantity: string | number): bigint {
  const m = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(String(quantity).trim());
  if (!m) throw new RangeError(`Invalid quantity: ${String(quantity)}`);
  const [, whole = '0', frac = ''] = m;
  const value = BigInt(whole + frac.padEnd(3, '0'));
  if (value <= 0n) throw new RangeError('Quantity must be more than zero');
  return value;
}

/**
 * quantity × unit price, rounded half up to a whole minor unit, in integer arithmetic.
 * Mirrors app.proposal_item_amount() (Postgres round() on numeric).
 */
export function lineAmount(quantity: string | number, unitPriceMinor: MinorUnits): MinorUnits {
  if (!Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 0) {
    throw new RangeError('Unit price must be a whole, non-negative number of minor units');
  }
  const product = quantityThousandths(quantity) * BigInt(unitPriceMinor);
  const rounded = (product + 500n) / 1000n;
  const n = Number(rounded);
  if (!Number.isSafeInteger(n)) throw new RangeError('Amount is too large');
  return n;
}

export interface ProposalTotals {
  oneTime: MinorUnits;
  recurring: Record<RecurringInterval, MinorUnits>;
  /** Everything, as stored in proposals.subtotal_minor. */
  subtotal: MinorUnits;
}

export function proposalTotals(lines: readonly LineInput[]): ProposalTotals {
  const totals: ProposalTotals = {
    oneTime: 0,
    recurring: { monthly: 0, quarterly: 0, yearly: 0 },
    subtotal: 0,
  };
  for (const line of lines) {
    const amount = lineAmount(line.quantity, line.unit_price_minor);
    if (line.kind === 'recurring') {
      totals.recurring[line.interval ?? 'monthly'] += amount;
    } else {
      totals.oneTime += amount;
    }
    totals.subtotal += amount;
  }
  return totals;
}
