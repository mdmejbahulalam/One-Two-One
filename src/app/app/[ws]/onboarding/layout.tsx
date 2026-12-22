import { notFound } from 'next/navigation';
import { PageTabs } from '@/components/shell/page-tabs';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

/** Form and checklist builders are owner/admin tools; members get a 404. */
export default async function OnboardingLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/onboarding'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const base = `/app/${ctx.workspace.slug}/onboarding`;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-fg">Onboarding</h1>
      <PageTabs
        label="Onboarding"
        tabs={[
          { label: 'Intake forms', href: `${base}/forms` },
          { label: 'Checklists', href: `${base}/checklists` },
        ]}
      />
      <div>{children}</div>
    </div>
  );
}
