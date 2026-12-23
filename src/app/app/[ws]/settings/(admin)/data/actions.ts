'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/actions';
import { requireRecentMfa, requireRole, requireWorkspace } from '@/lib/auth/session';
import type { ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

/** Owner/admin queue a workspace export (AAL2 when MFA is enrolled; the RPC re-checks). */
export async function requestExportAction(slug: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ['owner', 'admin']);
    requireRecentMfa(ctx);
    const supabase = await createClient();
    const { error } = await supabase.rpc('request_workspace_export', { p_ws: ctx.workspace.id });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/settings/data`);
  return result;
}

const confirmSchema = z.strictObject({ confirm: z.string().max(200) });

/** Owner schedules deletion after typing the workspace name; 7 days to cancel. */
export async function requestDeletionAction(
  slug: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ['owner']);
    requireRecentMfa(ctx);
    const { confirm } = confirmSchema.parse({ confirm: form.get('confirm') ?? '' });
    const supabase = await createClient();
    const { error } = await supabase.rpc('request_workspace_deletion', {
      p_ws: ctx.workspace.id,
      p_confirm: confirm,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

export async function cancelDeletionAction(slug: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ['owner']);
    requireRecentMfa(ctx);
    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_workspace_deletion', { p_ws: ctx.workspace.id });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}
