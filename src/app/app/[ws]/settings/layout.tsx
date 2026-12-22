import { notFound } from 'next/navigation';
import { settingsTabs } from '@/components/shell/nav';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { PageTabs } from '@/components/shell/page-tabs';

/** Settings pages so far are owner/admin only; members get a 404 rather than a hint. */
export default async function SettingsLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/settings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-fg">Settings</h1>
      <PageTabs label="Settings" tabs={settingsTabs(ctx.workspace.slug)} />
      <div>{children}</div>
    </div>
  );
}
