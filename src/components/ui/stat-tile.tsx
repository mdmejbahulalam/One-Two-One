import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function StatTile({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass flex flex-col gap-1 p-4', className)}>
      <p className="text-sm text-fg-secondary">{label}</p>
      <p className="num text-left text-xl font-semibold text-fg">{value}</p>
      {hint ? <p className="text-sm text-fg-muted">{hint}</p> : null}
    </div>
  );
}
