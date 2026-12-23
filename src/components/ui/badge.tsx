import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-hover text-fg-secondary ring-1 ring-border-strong ring-inset',
        accent: 'bg-accent-soft text-accent-text',
        success: 'bg-success-bg text-success',
        warning: 'bg-warning-bg text-warning',
        danger: 'bg-danger-bg text-danger',
        info: 'bg-info-bg text-info',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

export function Badge({
  className,
  tone,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** Maps a domain status to a tone. Colour is never the only signal: the label is always shown. */
const STATUS_TONES: Record<string, BadgeTone> = {
  active: 'success',
  accepted: 'success',
  paid: 'success',
  signed: 'success',
  approved: 'success',
  done: 'success',
  pending: 'warning',
  sent: 'info',
  viewed: 'info',
  in_progress: 'info',
  draft: 'neutral',
  lead: 'neutral',
  onboarding: 'info',
  ended: 'neutral',
  open: 'warning',
  fulfilled: 'success',
  submitted: 'success',
  cancelled: 'neutral',
  todo: 'neutral',
  paused: 'warning',
  overdue: 'danger',
  partial: 'warning',
  expired: 'danger',
  revoked: 'danger',
  rejected: 'danger',
  void: 'danger',
  archived: 'neutral',
  declined: 'danger',
  blocked: 'danger',
  in_review: 'warning',
  qc_pending: 'warning',
  qc_passed: 'success',
  shared: 'info',
  changes_requested: 'warning',
  planned: 'neutral',
  on_hold: 'warning',
  completed: 'success',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const text = label ?? status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return (
    <Badge tone={STATUS_TONES[status] ?? 'neutral'}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {text}
    </Badge>
  );
}
