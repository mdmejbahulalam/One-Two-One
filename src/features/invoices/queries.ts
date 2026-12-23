import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { InvoiceStatus } from '@/lib/invoices/rules';
import { decodeCursor, encodeCursor, PAGE_SIZE, pgrstQuote, takePage } from '@/lib/pagination';
import { createClient } from '@/lib/supabase/server';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export interface InvoiceRow {
  id: string;
  number: string;
  status: InvoiceStatus;
  clientId: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  totalMinor: number;
  paidMinor: number;
  currency: string;
  scheduled: boolean;
}

export interface InvoiceDetail extends InvoiceRow {
  taxRateBps: number;
  subtotalMinor: number;
  taxMinor: number;
  notes: string;
  sentAt: string | null;
  voidedAt: string | null;
  pdfFileId: string | null;
  proposal: { id: string; number: string } | null;
  items: {
    id: string;
    description: string;
    quantity: number;
    unitPriceMinor: number;
    amountMinor: number;
    changeRequestId: string | null;
  }[];
  payments: {
    id: string;
    amountMinor: number;
    method: 'manual' | 'stripe' | 'bank' | 'other';
    paidAt: string;
    reference: string | null;
  }[];
}

const LIST_COLUMNS =
  'id, number, status, client_id, issue_date, due_date, total_minor, amount_paid_minor, currency, schedule_id, client:clients!inner(name, deleted_at)';

type ListRow = {
  id: string;
  number: string;
  status: InvoiceStatus;
  client_id: string;
  issue_date: string;
  due_date: string;
  total_minor: number;
  amount_paid_minor: number;
  currency: string;
  schedule_id: string | null;
  client: { name: string };
};

const toRow = (i: ListRow): InvoiceRow => ({
  id: i.id,
  number: i.number,
  status: i.status,
  clientId: i.client_id,
  clientName: i.client.name,
  issueDate: i.issue_date,
  dueDate: i.due_date,
  totalMinor: i.total_minor,
  paidMinor: i.amount_paid_minor,
  currency: i.currency,
  scheduled: i.schedule_id !== null,
});

/** Invoices of a workspace (owner/admin) or of the portal user's client (RLS decides). */
export async function listInvoices(
  workspaceId: string,
  filter: { clientId?: string; statuses?: InvoiceStatus[]; cursor?: unknown } = {},
): Promise<{ rows: InvoiceRow[]; nextCursor: string | null }> {
  const supabase = await createClient();
  let q = supabase
    .from('invoices')
    .select(LIST_COLUMNS)
    .eq('workspace_id', workspaceId)
    .is('client.deleted_at', null)
    .order('issue_date', { ascending: false })
    .order('number', { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (filter.clientId) q = q.eq('client_id', filter.clientId);
  if (filter.statuses?.length) q = q.in('status', filter.statuses);
  // Keyset on (issue_date, number), matching the sort and invoices_workspace_issue_idx.
  const after = decodeCursor(filter.cursor, 2);
  if (after) {
    const [date, num] = after.map(pgrstQuote);
    q = q.or(`issue_date.lt.${date ?? ''},and(issue_date.eq.${date ?? ''},number.lt.${num ?? ''})`);
  }
  const { data, error } = await q;
  if (error) throw error;
  const page = takePage((data as unknown as ListRow[]).map(toRow));
  const last = page.rows.at(-1);
  return {
    rows: page.rows,
    nextCursor: page.hasMore && last ? encodeCursor([last.issueDate, last.number]) : null,
  };
}

export const getInvoice = cache(async (workspaceId: string, id: string): Promise<InvoiceDetail> => {
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from('invoices')
    .select(
      `${LIST_COLUMNS}, tax_rate_bps, subtotal_minor, tax_minor, notes, sent_at, voided_at, pdf_file_id,
       proposal:proposals(id, number),
       invoice_items(id, description, quantity, unit_price_minor, amount_minor, change_request_id, position, created_at),
       payments(id, amount_minor, method, paid_at, reference)`,
    )
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('client.deleted_at', null)
    .maybeSingle();
  if (!data) notFound();
  const d = data as unknown as ListRow & {
    tax_rate_bps: number;
    subtotal_minor: number;
    tax_minor: number;
    notes: string | null;
    sent_at: string | null;
    voided_at: string | null;
    pdf_file_id: string | null;
    proposal: { id: string; number: string } | null;
    invoice_items: {
      id: string;
      description: string;
      quantity: number;
      unit_price_minor: number;
      amount_minor: number;
      change_request_id: string | null;
      position: number;
      created_at: string;
    }[];
    payments: {
      id: string;
      amount_minor: number;
      method: 'manual' | 'stripe' | 'bank' | 'other';
      paid_at: string;
      reference: string | null;
    }[];
  };
  return {
    ...toRow(d),
    taxRateBps: d.tax_rate_bps,
    subtotalMinor: d.subtotal_minor,
    taxMinor: d.tax_minor,
    notes: d.notes ?? '',
    sentAt: d.sent_at,
    voidedAt: d.voided_at,
    pdfFileId: d.pdf_file_id,
    proposal: d.proposal,
    items: [...d.invoice_items]
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .map((i) => ({
        id: i.id,
        description: i.description,
        quantity: i.quantity,
        unitPriceMinor: i.unit_price_minor,
        amountMinor: i.amount_minor,
        changeRequestId: i.change_request_id,
      })),
    payments: [...d.payments]
      .sort((a, b) => a.paid_at.localeCompare(b.paid_at))
      .map((p) => ({
        id: p.id,
        amountMinor: p.amount_minor,
        method: p.method,
        paidAt: p.paid_at,
        reference: p.reference,
      })),
  };
});

export interface ScheduleRow {
  id: string;
  clientId: string;
  clientName: string;
  interval: 'monthly' | 'quarterly' | 'yearly';
  nextRunDate: string;
  endDate: string | null;
  autoSend: boolean;
  netDays: number;
  active: boolean;
  currency: string;
  items: { description: string; quantity: number; unit_price_minor: number }[];
}

export async function listSchedules(workspaceId: string): Promise<ScheduleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invoice_schedules')
    .select(
      'id, client_id, interval, next_run_date, end_date, auto_send, net_days, active, currency, items, client:clients!inner(name, deleted_at)',
    )
    .eq('workspace_id', workspaceId)
    .is('client.deleted_at', null)
    .order('active', { ascending: false })
    .order('next_run_date');
  if (error) throw error;
  return data.map((s) => ({
    id: s.id,
    clientId: s.client_id,
    clientName: s.client.name,
    interval: s.interval,
    nextRunDate: s.next_run_date,
    endDate: s.end_date,
    autoSend: s.auto_send,
    netDays: s.net_days,
    active: s.active,
    currency: s.currency,
    items: Array.isArray(s.items)
      ? (s.items as { description: string; quantity?: number; unit_price_minor: number }[]).map(
          (i) => ({
            description: i.description,
            quantity: i.quantity ?? 1,
            unit_price_minor: i.unit_price_minor,
          }),
        )
      : [],
  }));
}
