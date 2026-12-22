import type { Metadata } from 'next';
import Link from 'next/link';
import { ProposalDocument } from '@/components/sales/proposal-document';
import { StatusBadge } from '@/components/ui/badge';
import { requirePortal } from '@/features/portal/session';
import { getProposal } from '@/features/sales/queries';
import { formatDueDate } from '@/lib/dates';
import { PROPOSAL_STATUS_LABELS } from '@/lib/validation/sales';
import { acceptProposalAction, markProposalViewedAction } from '../../sales-actions';
import { AcceptProposal, MarkViewed } from './proposal-client';

export const metadata: Metadata = { title: 'Proposal' };

export default async function PortalProposalPage({
  params,
}: PageProps<'/portal/[ws]/proposals/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  const p = await getProposal(ctx.workspace.id, id);
  const slug = ctx.workspace.slug;
  const open = p.status === 'sent' || p.status === 'viewed';
  return (
    <>
      {p.status === 'sent' ? (
        <MarkViewed mark={markProposalViewedAction.bind(null, slug, p.id)} />
      ) : null}
      <header className="flex flex-col gap-2">
        <Link href={`/portal/${slug}`} className="text-sm">
          ← Back to your portal
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{p.title}</h1>
          <StatusBadge status={p.status} label={PROPOSAL_STATUS_LABELS[p.status]} />
        </div>
        <p className="text-base text-fg-secondary">
          From {ctx.workspace.name}
          {p.validUntil ? ` · valid until ${formatDueDate(p.validUntil)}` : ''}
        </p>
      </header>
      <div className="rounded-lg border border-border-subtle bg-raised p-6">
        <ProposalDocument
          sections={p}
          revisionLimit={p.revisionLimit}
          currency={p.currency}
          items={p.items.map((i) => ({
            kind: i.kind,
            interval: i.interval,
            description: i.description,
            quantity: i.quantity,
            unit_price_minor: i.unitPriceMinor,
            amount_minor: i.amountMinor,
          }))}
        />
      </div>
      {open ? (
        <AcceptProposal accept={acceptProposalAction.bind(null, slug, p.id)} />
      ) : p.contract ? (
        <p className="text-base">
          <Link href={`/portal/${slug}/contracts/${p.contract.id}`}>
            {p.contract.status === 'sent' ? 'Sign the contract' : 'View the contract'}
          </Link>
        </p>
      ) : null}
    </>
  );
}
