import { Receipt } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { InvoicesTable } from '@/components/invoices/invoices-table';
import { CursorPager } from '@/components/ui/cursor-pager';
import { EmptyState } from '@/components/ui/states';
import { listInvoices } from '@/features/invoices/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { UNPAID_STATUSES, type InvoiceStatus } from '@/lib/invoices/rules';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { createInvoiceAction } from './actions';
import { NewInvoiceDialog } from './new-invoice-dialog';

export const metadata: Metadata = { title: 'Invoices' };

const FILTERS: { key: string; label: string; statuses?: InvoiceStatus[] }[] = [
  { key: 'all', label: 'All' },
  { key: 'unpaid', label: 'Unpaid', statuses: [...UNPAID_STATUSES] },
  { key: 'overdue', label: 'Overdue', statuses: ['overdue'] },
  { key: 'draft', label: 'Drafts', statuses: ['draft'] },
  { key: 'paid', label: 'Paid', statuses: ['paid'] },
];

export default async function InvoicesPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/invoices'>) {
  const { ws } = await params;
  const { status, after } = await searchParams;
  const ctx = await requireWorkspace(ws);
  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0];
  const supabase = await createClient();
  const [{ rows, nextCursor }, { data: clients }, { data: proposals }] = await Promise.all([
    listInvoices(ctx.workspace.id, { statuses: filter?.statuses, cursor: after }),
    supabase
      .from('clients')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .order('name'),
    supabase
      .from('proposals')
      .select('id, number, title, client:clients!inner(name, deleted_at)')
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'accepted')
      .is('client.deleted_at', null)
      .order('accepted_at', { ascending: false }),
  ]);
  const slug = ctx.workspace.slug;
  const listHref = (cursor?: string) => {
    const qs = new URLSearchParams();
    if (filter && filter.key !== 'all') qs.set('status', filter.key);
    if (cursor) qs.set('after', cursor);
    const str = qs.toString();
    return `/app/${slug}/invoices${str ? `?${str}` : ''}`;
  };
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Invoices</h1>
          <p className="text-base text-fg-secondary">
            Send invoices, record payments and follow what is still due.
          </p>
        </div>
        <NewInvoiceDialog
          clients={(clients ?? []).map((c) => ({ value: c.id, label: c.name }))}
          proposals={(proposals ?? []).map((p) => ({
            value: p.id,
            label: `${p.number} ${p.title} (${p.client.name})`,
          }))}
          create={createInvoiceAction.bind(null, slug)}
        />
      </header>
      <nav aria-label="Filter invoices" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={
              f.key === 'all' ? `/app/${slug}/invoices` : `/app/${slug}/invoices?status=${f.key}`
            }
            aria-current={f === filter ? 'page' : undefined}
            className={cn(
              'rounded-full border border-border-subtle px-3 py-1 text-sm no-underline',
              f === filter ? 'bg-accent-soft text-accent-text' : 'text-fg-secondary hover:bg-hover',
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <>
          <InvoicesTable rows={rows} showClient hrefFor={(id) => `/app/${slug}/invoices/${id}`} />
          <CursorPager
            label="Invoices"
            first={after ? listHref() : null}
            next={nextCursor ? listHref(nextCursor) : null}
          />
        </>
      ) : (
        <EmptyState
          icon={Receipt}
          title={
            filter?.key === 'all'
              ? 'No invoices yet'
              : `No ${filter?.label.toLowerCase() ?? ''} invoices`
          }
          description="Start one from scratch, from an accepted proposal or from approved change requests."
        />
      )}
    </>
  );
}
