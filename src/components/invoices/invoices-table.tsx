import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import type { InvoiceRow } from '@/features/invoices/queries';
import { formatDueDate } from '@/lib/dates';
import { INVOICE_STATUS_LABELS } from '@/lib/invoices/rules';

/** Invoice list for the agency (links into /app) or the portal (links into /portal). */
export function InvoicesTable({
  rows,
  hrefFor,
  showClient = false,
  caption = 'Invoices',
}: {
  rows: InvoiceRow[];
  hrefFor: (id: string) => string;
  showClient?: boolean;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-raised">
      <table className="w-full text-left text-base" data-testid="invoices-table">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-sm text-fg-muted">
          <tr>
            <th scope="col" className="p-3 font-medium">
              Invoice
            </th>
            {showClient ? (
              <th scope="col" className="p-3 font-medium">
                Client
              </th>
            ) : null}
            <th scope="col" className="p-3 font-medium">
              Status
            </th>
            <th scope="col" className="p-3 font-medium">
              Due
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              Total
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              Still due
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => {
            const open = i.status === 'sent' || i.status === 'partial' || i.status === 'overdue';
            return (
              <tr key={i.id} className="border-t border-border-subtle">
                <td className="p-3">
                  <Link href={hrefFor(i.id)} className="num font-medium">
                    {i.number}
                  </Link>
                  {i.scheduled ? <div className="text-sm text-fg-muted">Recurring</div> : null}
                </td>
                {showClient ? <td className="p-3">{i.clientName}</td> : null}
                <td className="p-3">
                  <StatusBadge status={i.status} label={INVOICE_STATUS_LABELS[i.status]} />
                </td>
                <td className="num p-3">{formatDueDate(i.dueDate)}</td>
                <td className="p-3 text-right">
                  <Money amountMinor={i.totalMinor} currency={i.currency} />
                </td>
                <td className="p-3 text-right">
                  {open ? (
                    <Money amountMinor={i.totalMinor - i.paidMinor} currency={i.currency} />
                  ) : (
                    <span className="text-fg-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
