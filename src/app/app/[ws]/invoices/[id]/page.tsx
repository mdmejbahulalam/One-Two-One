import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { getInvoice } from '@/features/invoices/queries';
import { invoiceTimeMinutes, listUnbilledByClient } from '@/features/time/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate, todayInTimeZone } from '@/lib/dates';
import {
  bpsToPercent,
  describeOffset,
  INVOICE_STATUS_LABELS,
  reminderDates,
} from '@/lib/invoices/rules';
import { formatMoney, fromMinorUnits } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import { formatMinutes } from '@/lib/time/duration';
import { PAYMENT_METHOD_LABELS } from '@/lib/validation/invoices';
import { billTimeAction, releaseTimeAction } from '../../time/actions';
import {
  deleteDraftAction,
  recordPaymentAction,
  saveInvoiceAction,
  sendInvoiceAction,
  voidInvoiceAction,
} from '../actions';
import { InvoiceControls, RecordPaymentDialog } from './invoice-controls';
import { BillTimeDialog, InvoiceTime } from './bill-time';
import { InvoiceEditor } from './invoice-editor';

export const metadata: Metadata = { title: 'Invoice' };

export default async function InvoicePage({ params }: PageProps<'/app/[ws]/invoices/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const invoice = await getInvoice(ctx.workspace.id, id);
  const slug = ctx.workspace.slug;
  const tz = ctx.workspace.timezone;
  const today = todayInTimeZone(tz);
  const money = (v: number) => formatMoney(v, invoice.currency);
  const due = invoice.totalMinor - invoice.paidMinor;
  const unpaid = ['sent', 'partial', 'overdue'].includes(invoice.status);
  const isDraft = invoice.status === 'draft';
  const [billedMinutes, unbilled] = await Promise.all([
    invoiceTimeMinutes(ctx.workspace.id, invoice.id),
    isDraft ? listUnbilledByClient(ctx.workspace.id, invoice.clientId) : Promise.resolve([]),
  ]);

  const supabase = await createClient();
  const { data: ws_ } = await supabase
    .from('workspaces')
    .select('invoice_reminder_days')
    .eq('id', ctx.workspace.id)
    .single();
  const offsets = ws_?.invoice_reminder_days ?? [];
  const upcoming = unpaid
    ? reminderDates(invoice.dueDate, offsets)
        .map((date, n) => ({ date, offset: [...new Set(offsets)].sort((a, b) => a - b)[n] ?? 0 }))
        .filter((r) => r.date >= today)
    : [];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-fg-muted">
            <Link href={`/app/${slug}/invoices`}>Invoices</Link> /{' '}
            <Link href={`/app/${slug}/clients/${invoice.clientId}`}>{invoice.clientName}</Link>
          </p>
          <h1 className="num flex items-center gap-3 text-xl font-semibold">
            {invoice.number}
            <StatusBadge status={invoice.status} label={INVOICE_STATUS_LABELS[invoice.status]} />
          </h1>
          <p className="text-base text-fg-secondary">
            Issued {formatDueDate(invoice.issueDate)} · Due {formatDueDate(invoice.dueDate)}
            {invoice.proposal ? (
              <>
                {' '}
                · From{' '}
                <Link href={`/app/${slug}/proposals/${invoice.proposal.id}`}>
                  {invoice.proposal.number}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unpaid ? (
            <RecordPaymentDialog
              currency={invoice.currency}
              dueLabel={money(due)}
              dueAmount={fromMinorUnits(due, invoice.currency)}
              today={today}
              record={recordPaymentAction.bind(null, slug, invoice.id)}
            />
          ) : null}
          <Button asChild variant="secondary">
            <a href={`/app/${slug}/invoices/${invoice.id}/pdf`} target="_blank" rel="noopener">
              {invoice.status === 'draft' ? 'Preview PDF' : 'Download PDF'}
            </a>
          </Button>
          {isDraft ? (
            <BillTimeDialog
              projects={unbilled}
              currency={invoice.currency}
              today={today}
              bill={billTimeAction.bind(null, slug, invoice.id)}
            />
          ) : null}
          <InvoiceControls
            status={invoice.status}
            number={invoice.number}
            clientName={invoice.clientName}
            totalLabel={money(invoice.totalMinor)}
            send={sendInvoiceAction.bind(null, slug, invoice.id)}
            voidInvoice={voidInvoiceAction.bind(null, slug, invoice.id)}
            deleteDraft={deleteDraftAction.bind(null, slug, invoice.id)}
          />
        </div>
      </header>

      {billedMinutes > 0 ? (
        <InvoiceTime
          label={`${formatMinutes(billedMinutes)} of tracked time is billed on this invoice.`}
          {...(isDraft ? { release: releaseTimeAction.bind(null, slug, invoice.id) } : {})}
        />
      ) : null}

      {invoice.status === 'draft' ? (
        <InvoiceEditor
          // Remount when lines change on the server (Add time), so the editor never saves stale lines.
          key={invoice.items.map((i) => i.id).join(',')}
          currency={invoice.currency}
          save={saveInvoiceAction.bind(null, slug, invoice.id)}
          initial={{
            issue_date: invoice.issueDate,
            due_date: invoice.dueDate,
            tax_rate: bpsToPercent(invoice.taxRateBps),
            notes: invoice.notes,
            items: invoice.items.map((i) => ({
              description: i.description,
              kind: 'one_time',
              interval: null,
              quantity: String(i.quantity),
              unit_price: fromMinorUnits(i.unitPriceMinor, invoice.currency),
              change_request_id: i.changeRequestId,
            })),
          }}
        />
      ) : (
        <>
          <section aria-labelledby="lines-heading" className="flex flex-col gap-3">
            <h2 id="lines-heading" className="text-lg font-semibold">
              Lines
            </h2>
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
                      Unit price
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
                        <Money amountMinor={i.unitPriceMinor} currency={invoice.currency} />
                      </td>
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
            {invoice.notes ? (
              <p className="text-base whitespace-pre-line">{invoice.notes}</p>
            ) : null}
          </section>

          <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
            <h2 id="payments-heading" className="text-lg font-semibold">
              Payments
            </h2>
            {invoice.payments.length ? (
              <ul className="flex flex-col gap-2" data-testid="payments">
                {invoice.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle p-3"
                  >
                    <span>
                      {formatDueDate(p.paidAt.slice(0, 10))} · {PAYMENT_METHOD_LABELS[p.method]}
                      {p.reference ? <span className="text-fg-muted"> · {p.reference}</span> : null}
                    </span>
                    <Money amountMinor={p.amountMinor} currency={invoice.currency} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-fg-secondary">No payments recorded yet.</p>
            )}
          </section>

          {unpaid ? (
            <section aria-labelledby="reminders-heading" className="flex flex-col gap-2">
              <h2 id="reminders-heading" className="text-lg font-semibold">
                Reminders
              </h2>
              {upcoming.length ? (
                <ul className="list-disc pl-5 text-base">
                  {upcoming.map((r) => (
                    <li key={r.date}>
                      {formatDueDate(r.date)} ({describeOffset(r.offset)})
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-base text-fg-secondary">No more reminders are scheduled.</p>
              )}
              <p className="text-sm text-fg-muted">
                Reminders stop as soon as the invoice is paid.{' '}
                <Link href={`/app/${slug}/invoices/reminders`}>Change reminder days</Link>
              </p>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
