import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/money';
import { CHANGE_REQUEST_STATUS_LABELS, type ChangeRequestStatus } from '@/lib/validation/scope';

export interface ChangeRequestView {
  id: string;
  number: string;
  title: string;
  description: string;
  status: ChangeRequestStatus;
  fee_delta_minor: number;
  date_delta_days: number;
  currency: string;
  requested_by_kind: 'team' | 'client';
  decision_reason: string | null;
  project: { name: string } | null;
}

export function feeImpact(minor: number, currency: string): string {
  return minor === 0
    ? 'No fee change'
    : formatMoney(minor, currency, 'en-US', { signDisplay: 'exceptZero' });
}

export function dateImpact(days: number): string {
  if (days === 0) return 'No date change';
  const n = Math.abs(days);
  return `${days > 0 ? '+' : '−'}${String(n)} day${n === 1 ? '' : 's'}`;
}

/** One change request with its fee and date impact; `children` holds the actions. */
export function ChangeRequestCard({
  cr,
  requestedBy,
  children,
}: {
  cr: ChangeRequestView;
  requestedBy: string;
  children?: ReactNode;
}) {
  return (
    <article
      id={cr.id}
      aria-labelledby={`cr-${cr.id}`}
      className="flex scroll-mt-20 flex-col gap-3 rounded-lg border border-border-subtle p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`cr-${cr.id}`} className="min-w-0 flex-1 font-semibold">
          <span className="text-fg-muted">{cr.number}</span> {cr.title}
        </h3>
        <StatusBadge status={cr.status} label={CHANGE_REQUEST_STATUS_LABELS[cr.status]} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
        <dt className="text-fg-muted">Fee</dt>
        <dd data-testid="cr-fee">{feeImpact(cr.fee_delta_minor, cr.currency)}</dd>
        <dt className="text-fg-muted">Timeline</dt>
        <dd>{dateImpact(cr.date_delta_days)}</dd>
        {cr.project ? (
          <>
            <dt className="text-fg-muted">Project</dt>
            <dd>{cr.project.name}</dd>
          </>
        ) : null}
        <dt className="text-fg-muted">Raised by</dt>
        <dd>{requestedBy}</dd>
        {cr.decision_reason ? (
          <>
            <dt className="text-fg-muted">Decision note</dt>
            <dd className="whitespace-pre-wrap">{cr.decision_reason}</dd>
          </>
        ) : null}
      </dl>
      {cr.description ? <p className="whitespace-pre-wrap">{cr.description}</p> : null}
      {children}
    </article>
  );
}

export const CHANGE_REQUEST_COLUMNS =
  'id, number, title, description, status, fee_delta_minor, date_delta_days, currency, requested_by_kind, requested_by, decision_reason, project:projects(name)';
