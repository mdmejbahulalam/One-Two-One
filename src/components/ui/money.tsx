import { formatMoney, type MinorUnits } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Money from integer minor units, tabular and right-aligned. */
export function Money({
  amountMinor,
  currency,
  className,
}: {
  amountMinor: MinorUnits;
  currency: string;
  className?: string;
}) {
  return <span className={cn('num', className)}>{formatMoney(amountMinor, currency)}</span>;
}
