import { CircleCheckBig } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { dateImpact, feeImpact } from '@/components/scope/change-request-card';
import { DecisionForm } from '@/components/scope/decision-form';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { decideOnBehalfAction } from '../scope-actions';

export const metadata: Metadata = { title: 'Approvals' };

/**
 * Everything waiting for a client decision, across the clients you can access (RLS),
 * plus deliverables past their contracted revisions (raise a change request).
 */
export default async function ApprovalsPage({ params }: PageProps<'/app/[ws]/approvals'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [{ data: deliverables }, { data: changes }, { data: revised }] = await Promise.all([
    supabase
      .from('deliverables')
      .select('id, title, shared_at, client:clients(id, name), project:projects(id, name)')
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'shared')
      .order('shared_at'),
    supabase
      .from('change_requests')
      .select(
        'id, number, title, fee_delta_minor, date_delta_days, currency, requested_by_kind, created_at, client:clients(id, name)',
      )
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'open')
      .order('created_at'),
    supabase
      .from('deliverables')
      .select(
        'id, title, revisions_used, client:clients(id, name), project:projects(id, name, proposal:proposals(revision_limit))',
      )
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'changes_requested'),
  ]);
  const slug = ctx.workspace.slug;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const overLimit = (revised ?? []).filter((d) => {
    const limit = d.project.proposal?.revision_limit;
    return limit !== undefined && d.revisions_used > limit;
  });
  const waiting = changes ?? [];
  const toPrice = waiting.filter((c) => c.requested_by_kind === 'client');
  const awaitingClient = waiting.filter((c) => c.requested_by_kind === 'team');
  const nothing = (deliverables ?? []).length + waiting.length + overLimit.length === 0;
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-semibold">Approvals</h1>
      {nothing ? (
        <EmptyState
          icon={CircleCheckBig}
          title="Nothing pending"
          description="Shared deliverables and change requests waiting for a decision appear here."
        />
      ) : null}

      {overLimit.length > 0 ? (
        <section aria-labelledby="over-heading" className="flex flex-col gap-3">
          <h2 id="over-heading" className="text-lg font-semibold">
            Over the revision limit
          </h2>
          <ul className="flex flex-col gap-2">
            {overLimit.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning-bg p-3"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{d.title}</span> ({d.client.name}) has used{' '}
                  {d.revisions_used} of {d.project.proposal?.revision_limit} contracted revisions.
                </span>
                <Link href={`/app/${slug}/clients/${d.client.id}/changes`}>
                  Raise a change request<span className="sr-only"> for {d.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(deliverables ?? []).length > 0 ? (
        <section aria-labelledby="deliverables-heading" className="flex flex-col gap-3">
          <h2 id="deliverables-heading" className="text-lg font-semibold">
            Deliverables waiting for the client
          </h2>
          {(deliverables ?? []).map((d) => (
            <article
              key={d.id}
              aria-label={d.title}
              className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
            >
              <div className="flex flex-wrap items-baseline gap-2">
                <Link
                  href={`/app/${slug}/projects/${d.project.id}?view=deliverables`}
                  className="font-medium"
                >
                  {d.title}
                </Link>
                <span className="text-sm text-fg-muted">
                  {d.client.name} · {d.project.name}
                  {d.shared_at ? (
                    <>
                      {' · shared '}
                      <RelativeTime value={d.shared_at} timeZone={ctx.workspace.timezone} />
                    </>
                  ) : null}
                </span>
              </div>
              {admin ? (
                <details className="rounded-md border border-border-subtle p-3">
                  <summary className="cursor-pointer font-medium">
                    Record the client&apos;s decision
                  </summary>
                  <div className="pt-3">
                    <DecisionForm
                      subject={d.title}
                      kind="deliverable"
                      onBehalf
                      decide={decideOnBehalfAction.bind(null, slug, 'deliverable', d.id)}
                    />
                  </div>
                </details>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}

      {[
        { key: 'client', title: 'Change requests waiting for the client', rows: awaitingClient },
        { key: 'price', title: 'Client requests to price', rows: toPrice },
      ]
        .filter((g) => g.rows.length > 0)
        .map((g) => (
          <section key={g.key} aria-labelledby={`${g.key}-heading`} className="flex flex-col gap-3">
            <h2 id={`${g.key}-heading`} className="text-lg font-semibold">
              {g.title}
            </h2>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
              {g.rows.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                  <Link
                    href={`/app/${slug}/clients/${c.client.id}/changes#${c.id}`}
                    className="min-w-0 flex-1 font-medium"
                  >
                    {c.number} {c.title}
                  </Link>
                  <span className="text-sm text-fg-muted">
                    {c.client.name} · {feeImpact(c.fee_delta_minor, c.currency)} ·{' '}
                    {dateImpact(c.date_delta_days)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
