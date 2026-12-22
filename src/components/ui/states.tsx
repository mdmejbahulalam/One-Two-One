import { AlertTriangle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Every empty list says what goes here and offers the next step (§8.7). */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-12 text-center',
        className,
      )}
    >
      {Icon ? <Icon className="size-8 text-fg-muted" aria-hidden /> : null}
      <div className="flex flex-col gap-1">
        <p className="text-md font-medium text-fg">{title}</p>
        {description ? (
          <p className="max-w-prose text-base text-fg-secondary">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  action,
  className,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-danger-solid/40 bg-danger-bg/40 px-6 py-10 text-center',
        className,
      )}
    >
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="text-md font-medium text-fg">{title}</p>
        {description ? (
          <p className="max-w-prose text-base text-fg-secondary">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
