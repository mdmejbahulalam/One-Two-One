import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PlanForm, SuspendForm, UnsuspendButton } from '@/components/platform/workspace-controls';
import { Badge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { StatTile } from '@/components/ui/stat-tile';
import { formatBytes } from '@/lib/files/format';
import { createClient } from '@/lib/supabase/server';
import { setPlanAction, suspendAction, unsuspendAction } from '../../actions';

export const metadata: Metadata = { title: 'Workspace' };

interface Detail {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  timezone: string;
  currency: string;
  require_mfa: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  deletion_requested_at: string | null;
  plan: string;
  subscription_status: string | null;
  billing_linked: boolean;
  usage: { clients: number; seats: number; storage_bytes: number };
  counts: { projects: number; invoices: number; portal_users: number };
  members: {
    email: string;
    role: string;
    joined_at: string;
    last_sign_in_at: string | null;
    mfa: boolean;
  }[];
  recent_actions: { action: string; at: string; actor: string | null }[];
}

export default async function AdminWorkspacePage({ params }: PageProps<'/admin/workspaces/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_workspace', { p_ws: id });
  if (error) notFound();
  const w = data as unknown as Detail;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/admin/workspaces" className="text-sm">
          ← Workspaces
        </Link>
        <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          {w.name}
          {w.suspended_at ? <Badge tone="danger">Suspended</Badge> : null}
          {w.deletion_requested_at ? <Badge tone="warning">Deletion requested</Badge> : null}
        </h1>
        <p className="text-base text-fg-secondary">
          {w.slug} · created <RelativeTime value={w.created_at} timeZone="UTC" /> · {w.timezone} ·{' '}
          {w.currency}
          {w.require_mfa ? ' · requires two-factor' : ''}
        </p>
        <p className="text-sm text-fg-secondary">
          Opening this page is recorded in the platform log.
        </p>
      </div>
      <section aria-label="Usage" className="grid gap-3 sm:grid-cols-4">
        <StatTile
          label="Plan"
          value={w.plan}
          hint={w.billing_linked ? `Billing: ${w.subscription_status ?? '—'}` : 'No billing linked'}
        />
        <StatTile
          label="Clients"
          value={String(w.usage.clients)}
          hint={`${String(w.counts.portal_users)} portal users`}
        />
        <StatTile
          label="Seats"
          value={String(w.usage.seats)}
          hint={`${String(w.counts.projects)} projects`}
        />
        <StatTile
          label="Storage"
          value={formatBytes(w.usage.storage_bytes)}
          hint={`${String(w.counts.invoices)} invoices`}
        />
      </section>
      <section aria-labelledby="members" className="flex flex-col gap-2">
        <h2 id="members" className="text-lg font-semibold">
          Team
        </h2>
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {w.members.map((m) => (
            <li key={m.email} className="flex flex-wrap items-center gap-3 p-3">
              <span className="min-w-0 flex-1 font-medium">{m.email}</span>
              <Badge tone="neutral">{m.role}</Badge>
              <Badge tone={m.mfa ? 'success' : 'neutral'}>
                {m.mfa ? 'Two-factor on' : 'No two-factor'}
              </Badge>
              <span className="text-sm text-fg-secondary">
                {m.last_sign_in_at ? (
                  <>
                    signed in <RelativeTime value={m.last_sign_in_at} timeZone="UTC" />
                  </>
                ) : (
                  'never signed in'
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="plan" className="glass flex flex-col gap-3 p-4">
        <h2 id="plan" className="text-lg font-semibold">
          Plan
        </h2>
        <PlanForm current={w.plan} setPlan={setPlanAction.bind(null, w.id)} />
      </section>
      <section aria-labelledby="suspension" className="glass flex flex-col gap-3 p-4">
        <h2 id="suspension" className="text-lg font-semibold">
          Suspension
        </h2>
        {w.suspended_at ? (
          <>
            <p className="text-base">
              Suspended <RelativeTime value={w.suspended_at} timeZone="UTC" />: {w.suspended_reason}
            </p>
            <div>
              <UnsuspendButton unsuspend={unsuspendAction.bind(null, w.id)} />
            </div>
          </>
        ) : (
          <SuspendForm name={w.name} suspend={suspendAction.bind(null, w.id)} />
        )}
      </section>
      <section aria-labelledby="recent" className="flex flex-col gap-2">
        <h2 id="recent" className="text-lg font-semibold">
          Recent actions in the workspace
        </h2>
        {w.recent_actions.length ? (
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {w.recent_actions.map((a, i) => (
              <li key={`${a.at}-${String(i)}`} className="flex flex-wrap gap-3 p-2 text-sm">
                <span className="font-mono">{a.action}</span>
                <span className="text-fg-secondary">{a.actor ?? 'system'}</span>
                <RelativeTime value={a.at} timeZone="UTC" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">Nothing recorded yet.</p>
        )}
      </section>
    </div>
  );
}
