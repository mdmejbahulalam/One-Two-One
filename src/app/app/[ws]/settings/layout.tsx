import { PageTabs } from '@/components/shell/page-tabs';
import { settingsTabs } from '@/components/shell/nav';
import { requireWorkspace } from '@/lib/auth/session';

/** Everyone has notification settings; the workspace tabs are owner/admin only ((admin) group). */
export default async function SettingsLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/settings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-fg">Settings</h1>
      <PageTabs label="Settings" tabs={settingsTabs(ctx.workspace.slug, ctx.role)} />
      <div>{children}</div>
    </div>
  );
}
