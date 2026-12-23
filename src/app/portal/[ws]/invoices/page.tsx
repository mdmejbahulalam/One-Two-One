import { Receipt } from 'lucide-react';
import type { Metadata } from 'next';
import { InvoicesTable } from '@/components/invoices/invoices-table';
import { CursorPager } from '@/components/ui/cursor-pager';
import { EmptyState } from '@/components/ui/states';
import { listInvoices } from '@/features/invoices/queries';
import { requirePortal } from '@/features/portal/session';

export const metadata: Metadata = { title: 'Invoices' };

export default async function PortalInvoicesPage({
  params,
  searchParams,
}: PageProps<'/portal/[ws]/invoices'>) {
  const { ws } = await params;
  const { after } = await searchParams;
  const ctx = await requirePortal(ws);
  // RLS shows portal users only their own client's sent invoices (never drafts).
  const { rows, nextCursor } = await listInvoices(ctx.workspace.id, {
    clientId: ctx.client.id,
    cursor: after,
  });
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">Invoices</h1>
        <p className="text-base text-fg-secondary">
          Invoices from {ctx.workspace.name}, with what is still due.
        </p>
      </header>
      {rows.length ? (
        <InvoicesTable
          rows={rows}
          hrefFor={(id) => `/portal/${ctx.workspace.slug}/invoices/${id}`}
        />
      ) : null}
      {rows.length ? (
        <CursorPager
          label="Invoices"
          first={after ? `/portal/${ctx.workspace.slug}/invoices` : null}
          next={nextCursor ? `/portal/${ctx.workspace.slug}/invoices?after=${nextCursor}` : null}
        />
      ) : (
        <EmptyState
          icon={Receipt}
          title="No invoices yet"
          description="Invoices appear here once they are sent to you."
        />
      )}
    </div>
  );
}
