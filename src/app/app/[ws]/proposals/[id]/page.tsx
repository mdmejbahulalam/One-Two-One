import type { Metadata } from 'next';
import Link from 'next/link';
import { ProposalDocument } from '@/components/sales/proposal-document';
import { StatusBadge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { getProposal } from '@/features/sales/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { fromMinorUnits } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import { CONTRACT_STATUS_LABELS, PROPOSAL_STATUS_LABELS } from '@/lib/validation/sales';
import {
  deleteProposalAction,
  saveProposalAction,
  sendProposalAction,
  setProposalStatusAction,
} from '../actions';
import { ProposalActions } from './proposal-actions';
import { ProposalEditor } from './proposal-editor';

export const metadata: Metadata = { title: 'Proposal' };

export default async function ProposalPage({ params }: PageProps<'/app/[ws]/proposals/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const p = await getProposal(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: contacts }, { data: projectTemplates }] = await Promise.all([
    supabase
      .from('contacts')
      .select('id, full_name, email')
      .eq('client_id', p.clientId)
      .is('deleted_at', null)
      .not('email', 'is', null)
      .order('full_name'),
    supabase
      .from('project_templates')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .order('name'),
  ]);
  const slug = ctx.workspace.slug;
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const editable = p.status === 'draft';

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Link href={`/app/${slug}/proposals`} className="text-sm">
          ← Proposals
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{p.title}</h1>
          <StatusBadge status={p.status} label={PROPOSAL_STATUS_LABELS[p.status]} />
          <span className="num text-sm text-fg-muted">{p.number}</span>
        </div>
        <p className="text-base text-fg-secondary">
          For <Link href={`/app/${slug}/clients/${p.clientId}`}>{p.clientName}</Link>
          {p.sentAt ? (
            <>
              {' · sent '}
              <RelativeTime value={p.sentAt} timeZone={ctx.workspace.timezone} />
            </>
          ) : null}
          {p.viewedAt ? (
            <>
              {' · viewed '}
              <RelativeTime value={p.viewedAt} timeZone={ctx.workspace.timezone} />
            </>
          ) : null}
          {p.acceptedAt ? (
            <>
              {' · accepted '}
              <RelativeTime value={p.acceptedAt} timeZone={ctx.workspace.timezone} />
            </>
          ) : null}
        </p>
        {p.contract ? (
          <p className="text-base">
            Contract{' '}
            <Link href={`/app/${slug}/contracts/${p.contract.id}`}>{p.contract.number}</Link>:{' '}
            {CONTRACT_STATUS_LABELS[p.contract.status]}
          </p>
        ) : null}
        <ProposalActions
          status={p.status}
          isAdmin={isAdmin}
          contacts={(contacts ?? []).map((c) => ({
            value: c.id,
            label: `${c.full_name} (${c.email ?? ''})`,
          }))}
          send={sendProposalAction.bind(null, slug, p.id)}
          setStatus={setProposalStatusAction.bind(null, slug, p.id)}
          remove={deleteProposalAction.bind(null, slug, p.id)}
        />
      </header>

      {editable ? (
        <ProposalEditor
          currency={p.currency}
          isAdmin={isAdmin}
          projectTemplates={(projectTemplates ?? []).map((t) => ({ value: t.id, label: t.name }))}
          initial={{
            title: p.title,
            summary_md: p.summary_md,
            scope_md: p.scope_md,
            exclusions_md: p.exclusions_md,
            timeline_md: p.timeline_md,
            terms_md: p.terms_md,
            revision_limit: String(p.revisionLimit),
            valid_until: p.validUntil ?? '',
            project_template_id: p.projectTemplateId ?? '',
            client_status_on_accept: p.clientStatusOnAccept ?? '',
            items: p.items.map((i) => ({
              description: i.description,
              kind: i.kind,
              interval: i.interval,
              quantity: i.quantity,
              unit_price: fromMinorUnits(i.unitPriceMinor, p.currency),
            })),
          }}
          save={saveProposalAction.bind(null, slug, p.id)}
        />
      ) : (
        <div className="max-w-3xl rounded-lg border border-border-subtle bg-raised p-6">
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
      )}
    </div>
  );
}
