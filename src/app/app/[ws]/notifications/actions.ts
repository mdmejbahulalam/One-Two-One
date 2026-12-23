'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/actions';
import { requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { DIGEST_EVENT, TEAM_NOTIFICATION_EVENTS } from '@/lib/notifications/events';
import { createClient } from '@/lib/supabase/server';

/** Marks one notification (or all, when id is null) as read. RLS limits it to the user's own. */
export async function markReadAction(slug: string, id: string | null): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const supabase = await createClient();
    let q = supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('workspace_id', ctx.workspace.id)
      .eq('user_id', ctx.user.id)
      .is('read_at', null);
    if (id) q = q.eq('id', z.uuid().parse(id));
    const { error } = await q;
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

const teamPreferencesSchema = z.partialRecord(
  z.enum([...TEAM_NOTIFICATION_EVENTS.map((e) => e.event), DIGEST_EVENT]),
  z.enum(['email', 'in_app', 'off']),
);

/** The signed-in team member's own preference matrix (RLS: user_id = auth.uid()). */
export async function saveTeamPreferencesAction(
  slug: string,
  prefs: Record<string, string>,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const parsed = teamPreferencesSchema.safeParse(prefs);
    if (!parsed.success) throw new AppError('VALIDATION');
    const rows = Object.entries(parsed.data).map(([event, channel]) => ({
      workspace_id: ctx.workspace.id,
      user_id: ctx.user.id,
      event,
      channel,
    }));
    if (rows.length === 0) return null;
    const supabase = await createClient();
    const { error } = await supabase
      .from('notification_preferences')
      .upsert(rows, { onConflict: 'workspace_id,user_id,event' });
    if (error) throw error;
    return null;
  });
}
