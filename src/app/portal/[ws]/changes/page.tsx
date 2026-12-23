import type { Metadata } from 'next';
import { ChangeRequestCard, CHANGE_REQUEST_COLUMNS } from '@/components/scope/change-request-card';
import { DecisionForm } from '@/components/scope/decision-form';
import { WithdrawButton } from '@/components/scope/withdraw-button';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';
import {
  decideChangeRequestAction,
  raiseChangeRequestAction,
  withdrawChangeRequestAction,
} from '../scope-actions';
import { RaiseChangeForm } from './change-forms';

export const metadata: Metadata = { title: 'Change requests' };

/**
 * Changes to the agreed scope. The team proposes changes with a fee and date impact for
 * the client to approve or reject; the client can ask for a change and withdraw it while
 * it is open.
 */
export default async function PortalChanges({ params }: PageProps<'/portal/[ws]/changes'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  const [{ data: changes }, { data: projects }] = await Promise.all([
    supabase
      .from('change_requests')
      .select(CHANGE_REQUEST_COLUMNS)
      .eq('client_id', ctx.client.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('projects')
      .select('id, name')
      .eq('client_id', ctx.client.id)
      .in('status', ['planned', 'active', 'on_hold'])
      .order('created_at'),
  ]);
  const slug = ctx.workspace.slug;
  const rows = changes ?? [];
  const open = rows.filter((c) => c.status === 'open');
  const closed = rows.filter((c) => c.status !== 'open');
  const card = (c: (typeof rows)[number]) => (
    <ChangeRequestCard
      key={c.id}
      cr={c}
      requestedBy={c.requested_by_kind === 'team' ? ctx.workspace.name : ctx.client.name}
    >
      {c.status === 'open' && c.requested_by_kind === 'team' ? (
        <DecisionForm
          subject={`${c.number} ${c.title}`}
          kind="change"
          decide={decideChangeRequestAction.bind(null, slug, c.id)}
        />
      ) : null}
      {c.status === 'open' && c.requested_by_kind === 'client' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-fg-secondary">
            The team is reviewing this and will add any cost or timing change for you to approve.
          </p>
          {c.requested_by === ctx.user.id ? (
            <WithdrawButton
              title={c.title}
              withdraw={withdrawChangeRequestAction.bind(null, slug, c.id)}
            />
          ) : null}
        </div>
      ) : null}
    </ChangeRequestCard>
  );
  return (
    <>
      <section aria-labelledby="open-heading" className="flex flex-col gap-4">
        <h1 id="open-heading" className="text-xl font-semibold">
          Change requests
        </h1>
        {open.length === 0 ? (
          <p className="text-base text-fg-secondary">No open change requests.</p>
        ) : (
          open.map(card)
        )}
      </section>
      <section aria-labelledby="raise-heading" className="flex flex-col gap-3">
        <h2 id="raise-heading" className="text-lg font-semibold">
          Ask for a change
        </h2>
        <RaiseChangeForm
          projects={(projects ?? []).map((p) => ({ value: p.id, label: p.name }))}
          raise={raiseChangeRequestAction.bind(null, slug)}
        />
      </section>
      {closed.length > 0 ? (
        <section aria-labelledby="closed-heading" className="flex flex-col gap-4">
          <h2 id="closed-heading" className="text-lg font-semibold">
            Decided
          </h2>
          {closed.map(card)}
        </section>
      ) : null}
    </>
  );
}
