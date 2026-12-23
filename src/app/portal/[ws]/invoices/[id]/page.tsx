import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { getInvoice } from '@/features/invoices/queries';
import { requirePortal } from '@/features/portal/session';
import { formatDueDate } from '@/lib/dates';
import { serverEnv } from '@/lib/env';
import { bpsToPercent, INVOICE_STATUS_LABELS } from '@/lib/invoices/rules';
import { formatMoney } from '@/lib/money';
import { PAYMENT_METHOD_LABELS } from '@/lib/validation/invoices';
import { payInvoiceAction } from '../../invoice-actions';
import { PayButton } from './pay-button';

export const metadata: Metadata = { title: 'Invoice' };

export default async function PortalInvoicePage({
  params,
  searchParams,
}: PageProps<'/portal/[ws]/invoices/[id]'>) {
  const { ws, id } = await params;
  const { paid } = await searchParams;
  const ctx = await requirePortal(ws);
  const invoice = await getInvoice(ctx.workspace.id, id);
  const slug = ctx.workspace.slug;
  const money = (v: number) => formatMoney(v, invoice.currency);
  const due = invoice.totalMinor - invoice.paidMinor;
  const open = ['sent', 'partial', 'overdue'].includes(invoice.status) && due > 0;
  const online = serverEnv().PAYMENTS_PROVIDER === 'stripe';
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href={`/portal/${slug}/invoices`} className="text-sm">
            ← Invoices
          </Link>
          <h1 className="num flex items-center gap-3 text-xl font-semibold">
            Invoice {invoice.number}
            <StatusBadge status={invoice.status} label={INVOICE_STATUS_LABELS[invoice.status]} />
          </h1>
          <p className="text-base text-fg-secondary">
            Issued {formatDueDate(invoice.issueDate)} · Due {formatDueDate(invoice.dueDate)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {open && online ? (
            <PayButton
              label={`Pay ${money(due)}`}
              pay={payInvoiceAction.bind(null, slug, invoice.id)}
            />
          ) : null}
          <Button asChild variant="secondary">
            <a href={`/portal/${slug}/invoices/${invoice.id}/pdf`} target="_blank" rel="noopener">
              Download PDF
            </a>
          </Button>
        </div>
      </header>
      {paid === '1' && open ? (
        <p role="status" className="rounded-md border border-border-subtle bg-raised p-3 text-base">
          Thank you. Your payment is being confirmed and will show here shortly.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border-subtle bg-raised">
        <table className="w-full text-left text-base">
          <caption className="sr-only">Invoice lines</caption>
          <thead className="text-sm text-fg-muted">
            <tr>
              <th scope="col" className="p-3 font-medium">
                Description
              </th>
              <th scope="col" className="p-3 text-right font-medium">
                Qty
              </th>
              <th scope="col" className="p-3 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((i) => (
              <tr key={i.id} className="border-t border-border-subtle">
                <td className="p-3">{i.description}</td>
                <td className="num p-3 text-right">{i.quantity}</td>
                <td className="p-3 text-right">
                  <Money amountMinor={i.amountMinor} currency={invoice.currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-base">
        <dt className="text-fg-secondary">Subtotal</dt>
        <dd className="num text-right">{money(invoice.subtotalMinor)}</dd>
        <dt className="text-fg-secondary">Tax ({bpsToPercent(invoice.taxRateBps)}%)</dt>
        <dd className="num text-right">{money(invoice.taxMinor)}</dd>
        <dt className="font-semibold">Total</dt>
        <dd className="num text-right font-semibold">{money(invoice.totalMinor)}</dd>
        <dt className="text-fg-secondary">Paid</dt>
        <dd className="num text-right">{money(invoice.paidMinor)}</dd>
        <dt className="font-semibold">Still due</dt>
        <dd className="num text-right font-semibold" data-testid="invoice-due">
          {invoice.status === 'void' ? '—' : money(due)}
        </dd>
      </dl>
      {invoice.notes ? <p className="text-base whitespace-pre-line">{invoice.notes}</p> : null}
      {invoice.payments.length ? (
        <section aria-labelledby="payments-heading" className="flex flex-col gap-2">
          <h2 id="payments-heading" className="text-lg font-semibold">
            Payments received
          </h2>
          <ul className="flex flex-col gap-2">
            {invoice.payments.map((p) => (
              <li
                key={p.id}
                className="flex justify-between rounded-md border border-border-subtle p-3"
              >
                <span>
                  {formatDueDate(p.paidAt.slice(0, 10))} · {PAYMENT_METHOD_LABELS[p.method]}
                </span>
                <Money amountMinor={p.amountMinor} currency={invoice.currency} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
