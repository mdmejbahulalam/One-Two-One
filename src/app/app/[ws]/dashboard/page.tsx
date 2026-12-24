import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings, ShieldCheck, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { StatTile } from '@/components/ui/stat-tile';
import { WarningList } from '@/components/warnings/warning-list';
import { listWarnings } from '@/features/warnings/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate } from '@/lib/dates';
import { INVOICE_STATUS_LABELS } from '@/lib/invoices/rules';
import { formatMoney } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { snoozeWarningAction } from '../warnings/actions';

export const metadata: Metadata = { title: 'Home' };

interface Tiles {
  active_clients: number;
  overdue_tasks: number;
  pending_approvals: number;
  renewals_30: number;
  unpaid_minor: number | null;
  mrr_minor: number | null;
}

const AWAITING_LABELS: Record<string, string> = {
  deliverable: 'Deliverable',
  change_request: 'Change request',
  proposal: 'Proposal',
};

function Panel({
  id,
  title,
  action,
  empty,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section aria-labelledby={id} className="glass flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-md font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle">{children}</ul>
      ) : (
        <p className="text-base text-fg-secondary">{empty}</p>
      )}
    </section>
  );
}

export default async function DashboardPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/dashboard'>) {
  const { ws } = await params;
  const { tasks: taskScope } = await searchParams;
  const ctx = await requireWorkspace(ws);
  const base = `/app/${ctx.workspace.slug}`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const mine = taskScope !== 'all';
  const wsId = ctx.workspace.id;
  const supabase = await createClient();
  // One RPC per widget (security invoker: every number respects the caller's RLS).
  const [tiles, overdue, awaiting, invoicesDue, renewals, { count: clientCount }] =
    await Promise.all([
      supabase.rpc('dashboard_tiles', { p_ws: wsId }),
      supabase.rpc('dashboard_overdue_tasks', { p_ws: wsId, p_mine: mine }),
      supabase.rpc('dashboard_awaiting_client', { p_ws: wsId }),
      admin
        ? supabase.rpc('dashboard_invoices_due', { p_ws: wsId })
        : Promise.resolve({ data: [] }),
      supabase.rpc('dashboard_renewals', { p_ws: wsId }),
      supabase
        .from('clients')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', wsId)
        .is('deleted_at', null),
    ]);
  const warnings = await listWarnings(wsId);
  const t = (tiles.data ?? {}) as unknown as Tiles;
  const currency = ctx.workspace.currency;
  const fresh = (clientCount ?? 0) === 0;

  const steps = [
    ...(admin
      ? [
          {
            href: `${base}/settings/team`,
            icon: Users,
            title: 'Invite your team',
            body: 'Add admins and members and choose what they can do.',
          },
          {
            href: `${base}/settings/branding`,
            icon: Settings,
            title: 'Add your branding',
            body: 'Upload your logo and pick a brand colour for client-facing pages.',
          },
        ]
      : []),
    {
      href: `/mfa?next=${encodeURIComponent(`${base}/dashboard`)}`,
      icon: ShieldCheck,
      title: 'Protect your account',
      body: 'Turn on two-factor authentication with an authenticator app.',
    },
  ];

  const tileLinks: { label: string; value: ReactNode; href: string; testId: string }[] = [
    {
      label: 'Active clients',
      value: t.active_clients,
      href: `${base}/clients?status=active`,
      testId: 'tile-active-clients',
    },
    {
      label: 'Overdue tasks',
      value: t.overdue_tasks,
      href: `${base}/tasks`,
      testId: 'tile-overdue-tasks',
    },
    {
      label: 'Pending client approvals',
      value: t.pending_approvals,
      href: `${base}/approvals`,
      testId: 'tile-pending-approvals',
    },
    {
      label: 'Renewals in 30 days',
      value: t.renewals_30,
      href: `${base}/clients?renewal=30`,
      testId: 'tile-renewals',
    },
    ...(admin && t.unpaid_minor !== null && t.mrr_minor !== null
      ? [
          {
            label: 'Unpaid invoices',
            value: formatMoney(t.unpaid_minor, currency),
            href: `${base}/invoices?status=unpaid`,
            testId: 'tile-unpaid',
          },
          {
            label: 'Monthly recurring revenue',
            value: formatMoney(t.mrr_minor, currency),
            href: `${base}/clients?status=active`,
            testId: 'tile-mrr',
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-fg">
          {fresh ? `Welcome to ${ctx.workspace.name}` : 'Home'}
        </h1>
        <p className="text-base text-fg-secondary">
          {fresh ? 'Get your workspace ready.' : `What needs attention in ${ctx.workspace.name}.`}
        </p>
      </div>

      {fresh ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className="glass flex h-full flex-col gap-2 p-4 text-fg no-underline hover:border-border-strong"
              >
                <s.icon className="size-5 text-accent-text" aria-hidden />
                <span className="text-md font-medium">{s.title}</span>
                <span className="text-base text-fg-secondary">{s.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Key figures">
        {tileLinks.map((tile) => (
          <li key={tile.label}>
            <Link href={tile.href} className="block text-fg no-underline" data-testid={tile.testId}>
              <StatTile
                label={tile.label}
                value={tile.value}
                className="h-full hover:border-border-strong"
              />
            </Link>
          </li>
        ))}
      </ul>

      {warnings.length ? (
        <section aria-labelledby="warnings-heading" className="glass flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="warnings-heading" className="text-md font-semibold">
              Warnings ({warnings.length})
            </h2>
            <Link href={`${base}/warnings`} className="text-sm">
              See all warnings
            </Link>
          </div>
          <WarningList
            warnings={warnings.slice(0, 5)}
            base={base}
            snooze={snoozeWarningAction.bind(null, ctx.workspace.slug)}
          />
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          id="overdue-heading"
          title="Overdue tasks"
          empty={mine ? 'None of your tasks are overdue.' : 'No overdue tasks.'}
          action={
            <nav aria-label="Whose tasks" className="flex gap-2 text-sm">
              {[
                { label: 'Mine', href: `${base}/dashboard`, on: mine },
                { label: 'All', href: `${base}/dashboard?tasks=all`, on: !mine },
              ].map((f) => (
                <Link
                  key={f.label}
                  href={f.href}
                  aria-current={f.on ? 'page' : undefined}
                  className={cn(
                    'rounded-full px-2 py-0.5 no-underline',
                    f.on ? 'bg-accent-soft text-accent-text' : 'text-fg-secondary',
                  )}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
          }
        >
          {(overdue.data ?? []).map((task) => (
            <li key={task.id} className="flex flex-wrap items-center gap-2 py-2">
              <Link
                href={`${base}/projects/${task.project_id}`}
                className="min-w-0 flex-1 font-medium"
              >
                {task.title}
              </Link>
              <span className="text-sm text-fg-secondary">{task.client_name}</span>
              <span className="num text-sm text-danger">{formatDueDate(task.due_date)}</span>
            </li>
          ))}
        </Panel>

        <Panel
          id="awaiting-heading"
          title="Waiting for the client"
          empty="Nothing is waiting for a client."
        >
          {(awaiting.data ?? []).map((a) => (
            <li key={`${a.kind}-${a.id}`} className="flex flex-wrap items-center gap-2 py-2">
              <span className="text-sm text-fg-muted">{AWAITING_LABELS[a.kind] ?? a.kind}</span>
              <Link
                href={
                  a.kind === 'proposal'
                    ? `${base}/proposals/${a.id}`
                    : a.kind === 'change_request'
                      ? `${base}/clients/${a.client_id}/changes`
                      : `${base}/approvals`
                }
                className="min-w-0 flex-1 font-medium"
              >
                {a.title}
              </Link>
              <span className="text-sm text-fg-secondary">{a.client_name}</span>
            </li>
          ))}
        </Panel>

        {admin ? (
          <Panel
            id="invoices-heading"
            title="Invoices due this week"
            empty="No invoices are due in the next 7 days."
            action={
              <Link href={`${base}/invoices?status=unpaid`} className="text-sm">
                All unpaid
              </Link>
            }
          >
            {(invoicesDue.data ?? []).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
                <Link href={`${base}/invoices/${i.id}`} className="num font-medium">
                  {i.number}
                </Link>
                <span className="min-w-0 flex-1 text-sm text-fg-secondary">{i.client_name}</span>
                <StatusBadge status={i.status} label={INVOICE_STATUS_LABELS[i.status]} />
                <span className="num text-sm">{formatDueDate(i.due_date)}</span>
                <Money amountMinor={i.due_minor} currency={i.currency} />
              </li>
            ))}
          </Panel>
        ) : null}

        <Panel
          id="renewals-heading"
          title="Renewals in the next 30 days"
          empty="No renewals coming up."
          action={
            <Link href={`${base}/clients?renewal=30`} className="text-sm">
              All renewals
            </Link>
          }
        >
          {(renewals.data ?? []).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <Link href={`${base}/clients/${r.id}`} className="min-w-0 flex-1 font-medium">
                {r.name}
              </Link>
              {/* Null for members (the RPC hides money); generated types miss that. */}
              {(r.monthly_value_minor as number | null) !== null ? (
                <span className="text-sm text-fg-secondary">
                  <Money amountMinor={r.monthly_value_minor} currency={currency} />
                  /mo
                </span>
              ) : null}
              <span className="num text-sm">{formatDueDate(r.renewal_date)}</span>
            </li>
          ))}
        </Panel>
      </div>
    </div>
  );
}
