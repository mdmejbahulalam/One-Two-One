import { redirect } from 'next/navigation';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

export default async function SettingsIndex({ params }: PageProps<'/app/[ws]/settings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const first = hasRole(ctx.role, ['owner', 'admin']) ? 'general' : 'notifications';
  redirect(`/app/${ctx.workspace.slug}/settings/${first}`);
}
