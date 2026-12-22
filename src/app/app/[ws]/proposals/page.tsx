import { FileText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProposalsTable } from '@/components/sales/proposals-table';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { listProposalTemplates, listProposals } from '@/features/sales/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { createProposalAction } from './actions';
import { NewProposalDialog } from './new-proposal-dialog';

export const metadata: Metadata = { title: 'Proposals' };

export default async function ProposalsPage({ params }: PageProps<'/app/[ws]/proposals'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [rows, templates, { data: clients }] = await Promise.all([
    listProposals(ctx.workspace.id),
    listProposalTemplates(ctx.workspace.id),
    supabase
      .from('clients')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .order('name'),
  ]);
  const slug = ctx.workspace.slug;
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const dialog = (
    <NewProposalDialog
      clients={(clients ?? []).map((c) => ({ value: c.id, label: c.name }))}
      templates={templates.map((t) => ({ value: t.id, label: t.name }))}
      create={createProposalAction.bind(null, slug)}
    />
  );
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Proposals</h1>
          <p className="text-base text-fg-secondary">
            {isAdmin
              ? 'Draft, send and track proposals. Accepted proposals become contracts.'
              : 'Drafts you write here are sent by an owner or admin.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin ? (
            <Button asChild variant="ghost">
              <Link href={`/app/${slug}/proposals/templates`}>Templates</Link>
            </Button>
          ) : null}
          {dialog}
        </div>
      </header>
      {rows.length ? (
        <ProposalsTable rows={rows} slug={slug} showClient />
      ) : (
        <EmptyState
          icon={FileText}
          title="No proposals yet"
          description="Start one from a template, then send it to the client's portal."
        />
      )}
    </div>
  );
}
