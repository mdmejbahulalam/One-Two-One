import Link from 'next/link';
import { PageTabs } from '@/components/shell/page-tabs';
import { StatusBadge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { getClientHub } from '@/features/clients/hub';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { CLIENT_STATUS_LABELS } from '@/lib/validation/clients';

export default async function ClientLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/clients/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const base = `/app/${ctx.workspace.slug}/clients/${client.id}`;
  const tabs = [
    { label: 'Overview', href: base },
    { label: 'Contacts', href: `${base}/contacts` },
    { label: 'Onboarding', href: `${base}/onboarding` },
    { label: 'Proposals', href: `${base}/proposals` },
    { label: 'Projects', href: `${base}/projects` },
    { label: 'Changes', href: `${base}/changes` },
    ...(hasRole(ctx.role, ['owner', 'admin'])
      ? [{ label: 'Invoices', href: `${base}/invoices` }]
      : []),
    { label: 'Reports', href: `${base}/reports` },
    { label: 'Files', href: `${base}/files` },
    { label: 'Messages', href: `${base}/messages` },
    { label: 'Activity', href: `${base}/activity` },
  ];
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Link href={`/app/${ctx.workspace.slug}/clients`} className="text-sm">
          ← Clients
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{client.name}</h1>
          <StatusBadge status={client.status} label={CLIENT_STATUS_LABELS[client.status]} />
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-base sm:grid-cols-4">
          <div>
            <dt className="text-sm text-fg-muted">Decision maker</dt>
            <dd>{client.decisionMaker?.name ?? 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">MRR</dt>
            <dd>
              <Money amountMinor={client.monthlyValueMinor} currency={client.currency} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">Renewal date</dt>
            <dd>{client.renewalDate ?? 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">Assignees</dt>
            <dd>{client.assignees.map((a) => a.name).join(', ') || 'Nobody yet'}</dd>
          </div>
        </dl>
      </header>
      <PageTabs label="Client sections" tabs={tabs} />
      <div>{children}</div>
    </div>
  );
}
