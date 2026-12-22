import { Download, Plus, Upload } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { listClients } from '@/features/clients/queries';
import { listMembers } from '@/features/workspace/members';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { clientFiltersSchema } from '@/lib/validation/clients';
import { addTagAction, setClientStatusAction } from './actions';
import { ClientsTable } from './clients-table';

export const metadata: Metadata = { title: 'Clients' };

export default async function ClientsPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/clients'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const filters = clientFiltersSchema.parse({
    q: one(sp.q),
    status: one(sp.status),
    tag: one(sp.tag),
    assignee: one(sp.assignee),
    renewal: one(sp.renewal),
  });
  const supabase = await createClient();
  const [rows, members, { data: tags }] = await Promise.all([
    listClients(ctx.workspace.id, filters),
    listMembers(ctx.workspace.id),
    supabase.from('tags').select('id, name').eq('workspace_id', ctx.workspace.id).order('name'),
  ]);
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const slug = ctx.workspace.slug;
  const exportParams = new URLSearchParams();
  if (filters.q) exportParams.set('q', filters.q);
  if (filters.status) exportParams.set('status', filters.status);
  if (filters.tag) exportParams.set('tag', filters.tag);
  if (filters.assignee) exportParams.set('assignee', filters.assignee);
  if (filters.renewal) exportParams.set('renewal', String(filters.renewal));
  const exportHref = `/app/${slug}/clients/export${exportParams.size ? `?${exportParams.toString()}` : ''}`;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Clients</h1>
          <p className="text-base text-fg-secondary">
            {isAdmin ? 'Every client in this workspace.' : 'Clients you are assigned to.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost">
            <a href={exportHref} download>
              <Download aria-hidden /> Export CSV
            </a>
          </Button>
          {isAdmin ? (
            <>
              <Button asChild variant="secondary">
                <Link href={`/app/${slug}/clients/import`}>
                  <Upload aria-hidden /> Import
                </Link>
              </Button>
              <Button asChild variant="primary">
                <Link href={`/app/${slug}/clients/new`}>
                  <Plus aria-hidden /> New client
                </Link>
              </Button>
            </>
          ) : null}
        </div>
      </header>
      <ClientsTable
        slug={slug}
        rows={rows}
        filters={filters}
        tags={tags ?? []}
        members={members.map((m) => ({ id: m.id, name: m.name }))}
        canCreate={isAdmin}
        actions={{
          setStatus: setClientStatusAction.bind(null, slug),
          addTag: addTagAction.bind(null, slug),
        }}
      />
    </div>
  );
}
