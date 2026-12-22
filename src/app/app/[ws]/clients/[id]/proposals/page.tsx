import { FileText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProposalsTable } from '@/components/sales/proposals-table';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { listContracts, listProposalTemplates, listProposals } from '@/features/sales/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { CONTRACT_STATUS_LABELS } from '@/lib/validation/sales';
import { createProposalAction } from '../../../proposals/actions';
import { NewProposalDialog } from '../../../proposals/new-proposal-dialog';

export const metadata: Metadata = { title: 'Client proposals' };

export default async function ClientProposalsPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/proposals'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const [proposals, contracts, templates] = await Promise.all([
    listProposals(ctx.workspace.id, { clientId: client.id }),
    listContracts(ctx.workspace.id, client.id),
    listProposalTemplates(ctx.workspace.id),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="client-proposals" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="client-proposals" className="text-lg font-semibold">
            Proposals
          </h2>
          <NewProposalDialog
            clientId={client.id}
            clients={[{ value: client.id, label: client.name }]}
            templates={templates.map((t) => ({ value: t.id, label: t.name }))}
            create={createProposalAction.bind(null, slug)}
          />
        </div>
        {proposals.length ? (
          <ProposalsTable rows={proposals} slug={slug} />
        ) : (
          <EmptyState
            icon={FileText}
            title="No proposals yet"
            description="Create one, then send it to the client's portal."
          />
        )}
      </section>
      <section aria-labelledby="client-contracts" className="flex flex-col gap-3">
        <h2 id="client-contracts" className="text-lg font-semibold">
          Contracts
        </h2>
        {contracts.length ? (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
            {contracts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                <Link
                  href={`/app/${slug}/contracts/${c.id}`}
                  className="min-w-0 flex-1 font-medium"
                >
                  {c.title}
                </Link>
                <span className="num text-sm text-fg-muted">{c.number}</span>
                <StatusBadge status={c.status} label={CONTRACT_STATUS_LABELS[c.status]} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">
            A contract is created when the client accepts a proposal.
          </p>
        )}
      </section>
    </div>
  );
}
