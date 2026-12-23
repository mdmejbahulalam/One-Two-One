import { GitPullRequestArrow } from 'lucide-react';
import type { Metadata } from 'next';
import { ChangeRequestCard, CHANGE_REQUEST_COLUMNS } from '@/components/scope/change-request-card';
import { ChangeRequestDialog } from '@/components/scope/change-request-form';
import { DecisionForm } from '@/components/scope/decision-form';
import { WithdrawButton } from '@/components/scope/withdraw-button';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { fromMinorUnits } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import {
  createChangeRequestAction,
  decideOnBehalfAction,
  updateChangeRequestAction,
  withdrawTeamChangeRequestAction,
} from '../../../scope-actions';

export const metadata: Metadata = { title: 'Change requests' };

const EVENT_LABELS: Record<string, string> = {
  created: 'Created',
  updated: 'Edited',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  reopened: 'Reopened',
};

export default async function ClientChangesPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/changes'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: changes }, { data: projects }, { data: events }] = await Promise.all([
    supabase
      .from('change_requests')
      .select(`${CHANGE_REQUEST_COLUMNS}, project_id, milestone_id, invoice_on_approval`)
      .eq('client_id', client.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('projects')
      .select('id, name, milestones(id, title, position)')
      .eq('client_id', client.id)
      .is('deleted_at', null)
      .order('created_at'),
    supabase
      .from('change_request_events')
      .select('id, change_request_id, event, actor_kind, created_at')
      .eq('client_id', client.id)
      .order('created_at'),
  ]);
  const slug = ctx.workspace.slug;
  const currency = ctx.workspace.currency;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const choices = (projects ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    milestones: [...p.milestones]
      .sort((a, b) => a.position - b.position)
      .map((m) => ({ id: m.id, title: m.title })),
  }));
  const rows = changes ?? [];
  // Owners/admins see where an approved fee landed (members have no invoice access).
  const { data: invoiced } =
    admin && rows.some((c) => c.status === 'approved')
      ? await supabase
          .from('invoice_items')
          .select('change_request_id, invoice:invoices(number, status)')
          .in(
            'change_request_id',
            rows.filter((c) => c.status === 'approved').map((c) => c.id),
          )
      : { data: [] };
  const invoiceFor = new Map(
    (invoiced ?? []).map((i) => [i.change_request_id, i.invoice] as const),
  );
  return (
    <section aria-labelledby="changes-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="changes-heading" className="text-lg font-semibold">
          Change requests
        </h2>
        <ChangeRequestDialog
          mode="create"
          currency={currency}
          projects={choices}
          save={createChangeRequestAction.bind(null, slug, client.id)}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={GitPullRequestArrow}
          title="No change requests"
          description="Scope changes with a fee or timeline impact go here for the client to approve."
        />
      ) : (
        rows.map((c) => {
          const history = (events ?? []).filter((e) => e.change_request_id === c.id);
          return (
            <ChangeRequestCard
              key={c.id}
              cr={c}
              requestedBy={c.requested_by_kind === 'team' ? ctx.workspace.name : client.name}
            >
              {c.status === 'open' ? (
                <div className="flex flex-wrap gap-2">
                  <ChangeRequestDialog
                    mode="edit"
                    subject={`${c.number} ${c.title}`}
                    currency={currency}
                    projects={choices}
                    defaults={{
                      title: c.title,
                      description: c.description,
                      fee:
                        c.fee_delta_minor === 0
                          ? ''
                          : fromMinorUnits(c.fee_delta_minor, c.currency),
                      days: c.date_delta_days === 0 ? '' : String(c.date_delta_days),
                      projectId: c.project_id ?? '',
                      milestoneId: c.milestone_id ?? '',
                      invoiceOnApproval: c.invoice_on_approval,
                    }}
                    save={updateChangeRequestAction.bind(null, slug, c.id)}
                  />
                  {c.requested_by_kind === 'team' ? (
                    <WithdrawButton
                      title={c.title}
                      withdraw={withdrawTeamChangeRequestAction.bind(null, slug, c.id)}
                    />
                  ) : null}
                </div>
              ) : null}
              {c.status === 'open' && admin ? (
                <details className="rounded-md border border-border-subtle p-3">
                  <summary className="cursor-pointer font-medium">
                    Record the client&apos;s decision
                  </summary>
                  <div className="pt-3">
                    <DecisionForm
                      subject={`${c.number} ${c.title}`}
                      kind="change"
                      onBehalf
                      decide={decideOnBehalfAction.bind(null, slug, 'change', c.id)}
                    />
                  </div>
                </details>
              ) : null}
              {invoiceFor.get(c.id) ? (
                <p className="text-sm text-fg-secondary" data-testid="cr-invoice">
                  Fee added to {invoiceFor.get(c.id)?.status === 'draft' ? 'draft ' : ''}invoice{' '}
                  {invoiceFor.get(c.id)?.number}.
                </p>
              ) : null}
              {history.length > 0 ? (
                <details>
                  <summary className="cursor-pointer text-sm text-fg-secondary">
                    History ({history.length})
                  </summary>
                  <ol className="flex flex-col gap-1 pt-2 text-sm">
                    {history.map((e) => (
                      <li key={e.id}>
                        {EVENT_LABELS[e.event] ?? e.event} by{' '}
                        {e.actor_kind === 'client'
                          ? client.name
                          : e.actor_kind === 'member'
                            ? ctx.workspace.name
                            : 'the system'}{' '}
                        · <RelativeTime value={e.created_at} timeZone={ctx.workspace.timezone} />
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
            </ChangeRequestCard>
          );
        })
      )}
    </section>
  );
}
