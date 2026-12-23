import { notFound } from 'next/navigation';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

/** Workspace settings are owner/admin only; members get a 404 rather than a hint. */
export default async function AdminSettingsLayout({
  children,
  params,
}: LayoutProps<'/app/[ws]/settings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  return children;
}
