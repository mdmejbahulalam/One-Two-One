import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import type { ProposalRow } from '@/features/sales/queries';
import { formatDueDate } from '@/lib/dates';
import { PROPOSAL_STATUS_LABELS } from '@/lib/validation/sales';

export function ProposalsTable({
  rows,
  slug,
  showClient = false,
}: {
  rows: ProposalRow[];
  slug: string;
  showClient?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-raised">
      <table className="w-full text-left text-base">
        <caption className="sr-only">Proposals</caption>
        <thead className="text-sm text-fg-muted">
          <tr>
            <th scope="col" className="p-3 font-medium">
              Proposal
            </th>
            {showClient ? (
              <th scope="col" className="p-3 font-medium">
                Client
              </th>
            ) : null}
            <th scope="col" className="p-3 font-medium">
              Status
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              Total
            </th>
            <th scope="col" className="p-3 font-medium">
              Valid until
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="border-t border-border-subtle">
              <td className="p-3">
                <Link href={`/app/${slug}/proposals/${p.id}`} className="font-medium">
                  {p.title}
                </Link>
                <div className="num text-sm text-fg-muted">{p.number}</div>
              </td>
              {showClient ? (
                <td className="p-3">
                  <Link href={`/app/${slug}/clients/${p.clientId}`}>{p.clientName}</Link>
                </td>
              ) : null}
              <td className="p-3">
                <StatusBadge status={p.status} label={PROPOSAL_STATUS_LABELS[p.status]} />
              </td>
              <td className="p-3 text-right">
                <Money amountMinor={p.subtotalMinor} currency={p.currency} />
              </td>
              <td className="p-3">{p.validUntil ? formatDueDate(p.validUntil) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
