'use client';

import { Progress } from 'radix-ui';
import { cn } from '@/lib/utils';

export function ProgressBar({
  value,
  max = 100,
  label,
  className,
}: {
  value: number | null;
  max?: number;
  label: string;
  className?: string;
}) {
  const pct = value == null ? null : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <Progress.Root
      value={value}
      max={max}
      aria-label={label}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-hover', className)}
    >
      <Progress.Indicator
        className={cn(
          'h-full bg-accent transition-[width] duration-(--duration-base)',
          pct == null && 'w-1/3 animate-pulse',
        )}
        style={pct == null ? undefined : { width: `${pct}%` }}
      />
    </Progress.Root>
  );
}
