'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import type { ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { WARNING_KINDS } from '@/lib/warnings';

const snoozeSchema = z.object({
  kind: z.enum(WARNING_KINDS),
  subject_id: z.uuid(),
  client_id: z.uuid(),
});

/** Hide one warning from the whole team for 7 days. RLS checks access to the client. */
export async function snoozeWarningAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const v = parseInput(snoozeSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const until = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabase.from('warning_dismissals').upsert(
      {
        workspace_id: ctx.workspace.id,
        client_id: v.client_id,
        kind: v.kind,
        subject_id: v.subject_id,
        dismissed_by: ctx.user.id,
        until,
      },
      { onConflict: 'workspace_id,kind,subject_id' },
    );
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

/** Blank = off. Whole numbers within the database's ranges. */
const threshold = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((s, c) => {
      if (s === '') return null;
      const n = Number(s);
      if (!Number.isInteger(n) || n < min || n > max) {
        c.addIssue({
          code: 'custom',
          message: `Enter a whole number from ${String(min)} to ${String(max)}, or leave blank to turn off.`,
        });
        return z.NEVER;
      }
      return n;
    });

const settingsSchema = z.object({
  late_payment_days: threshold(0, 365),
  client_reply_days: threshold(1, 365),
  team_reply_days: threshold(1, 365),
  scope_requests: threshold(1, 100),
  scope_budget_pct: threshold(1, 1000),
});

export async function saveWarningSettingsAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const v = parseInput(settingsSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase
      .from('warning_settings')
      .upsert({ workspace_id: ctx.workspace.id, ...v }, { onConflict: 'workspace_id' });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}
