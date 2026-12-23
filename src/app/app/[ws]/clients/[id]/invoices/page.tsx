import { Receipt } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InvoicesTable } from '@/components/invoices/invoices-table';
import { CursorPager } from '@/components/ui/cursor-pager';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { listInvoices } from '@/features/invoices/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { createInvoiceAction } from '../../../invoices/actions';
import { NewInvoiceDialog } from '../../../invoices/new-invoice-dialog';

export const metadata: Metadata = { title: 'Client invoices' };

export default async function ClientInvoicesPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/clients/[id]/invoices'>) {
  const { ws, id } = await params;
  const { after } = await searchParams;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ rows, nextCursor }, { data: proposals }] = await Promise.all([
    listInvoices(ctx.workspace.id, { clientId: client.id, cursor: after }),
    supabase
      .from('proposals')
      .select('id, number, title')
      .eq('client_id', client.id)
      .eq('status', 'accepted')
      .order('accepted_at', { ascending: false }),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <section aria-labelledby="invoices-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="invoices-heading" className="text-lg font-semibold">
          Invoices
        </h2>
        <NewInvoiceDialog
          clientId={client.id}
          clients={[]}
          proposals={(proposals ?? []).map((p) => ({
            value: p.id,
            label: `${p.number} ${p.title}`,
          }))}
          create={createInvoiceAction.bind(null, slug)}
        />
      </div>
      {rows.length ? (
        <InvoicesTable
          rows={rows}
          caption={`Invoices for ${client.name}`}
          hrefFor={(invoiceId) => `/app/${slug}/invoices/${invoiceId}`}
        />
      ) : null}
      {rows.length ? (
        <CursorPager
          label="Invoices"
          first={after ? `/app/${slug}/clients/${client.id}/invoices` : null}
          next={
            nextCursor ? `/app/${slug}/clients/${client.id}/invoices?after=${nextCursor}` : null
          }
        />
      ) : (
        <EmptyState
          icon={Receipt}
          title="No invoices for this client yet"
          description="Create one here or let a recurring schedule do it."
        />
      )}
    </section>
  );
}
