import { notFound } from 'next/navigation';
import { PageTabs } from '@/components/shell/page-tabs';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

/** Invoices are owner/admin only; members get 404 like any page they cannot see. */
export default async function InvoicesLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/invoices'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const base = `/app/${ctx.workspace.slug}/invoices`;
  return (
    <div className="flex flex-col gap-6">
      <PageTabs
        label="Invoicing"
        tabs={[
          { label: 'Invoices', href: base },
          { label: 'Recurring', href: `${base}/recurring` },
          { label: 'Reminders', href: `${base}/reminders` },
        ]}
      />
      {children}
    </div>
  );
}
