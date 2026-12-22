import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listProposalTemplates } from '@/features/sales/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { fromMinorUnits } from '@/lib/money';
import { deleteProposalTemplateAction, saveProposalTemplateAction } from '../actions';
import { ProposalTemplatesEditor } from './templates-editor';

export const metadata: Metadata = { title: 'Proposal templates' };

export default async function ProposalTemplatesPage({
  params,
}: PageProps<'/app/[ws]/proposals/templates'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const templates = await listProposalTemplates(ctx.workspace.id);
  const slug = ctx.workspace.slug;
  const currency = ctx.workspace.currency;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={`/app/${slug}/proposals`} className="text-sm">
          ← Proposals
        </Link>
        <h1 className="text-xl font-semibold">Proposal templates</h1>
        <p className="text-base text-fg-secondary">
          Reusable sections and fees. Use {'{{client.name}}'}, {'{{workspace.name}}'} and{' '}
          {'{{today}}'}; they are filled in when a proposal is created.
        </p>
      </header>
      <ProposalTemplatesEditor
        currency={currency}
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          values: {
            summary_md: t.body.summary_md,
            scope_md: t.body.scope_md,
            exclusions_md: t.body.exclusions_md,
            timeline_md: t.body.timeline_md,
            terms_md: t.body.terms_md,
            revision_limit: String(t.body.revision_limit),
            items: t.body.items.map((i) => ({
              description: i.description,
              kind: i.kind,
              interval: i.interval,
              quantity: i.quantity,
              unit_price: fromMinorUnits(i.unit_price_minor, currency),
            })),
          },
        }))}
        save={saveProposalTemplateAction.bind(null, slug)}
        remove={deleteProposalTemplateAction.bind(null, slug)}
      />
    </div>
  );
}
