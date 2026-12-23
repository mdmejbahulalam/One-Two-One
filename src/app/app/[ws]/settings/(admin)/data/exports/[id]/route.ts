import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { exportDownloadUrl } from '@/features/workspace/data-rights/export';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

/**
 * Export download: an owner/admin of this workspace (RLS read of the export row), then a
 * 60-second signed URL. Read-only GET. Expired or other workspaces' exports are 404.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/app/[ws]/settings/data/exports/[id]'>,
) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin']) || !z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from('data_exports')
    .select('id')
    .eq('id', id)
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  if (!data) notFound();
  const url = await exportDownloadUrl(data.id, ctx.workspace.id);
  if (!url) notFound();
  redirect(url);
}
