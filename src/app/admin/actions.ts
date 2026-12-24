'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requirePlatformAdmin } from '@/features/platform/session';
import { parseInput, runAction } from '@/lib/actions';
import type { ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();

const planSchema = z.object({
  plan: z.enum(['free', 'pro', 'agency'], { error: 'Pick a plan.' }),
  note: z.string().trim().max(500, 'Keep the note under 500 characters.').default(''),
});

const suspendSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Give a reason. The workspace team sees it.')
    .max(500, 'Keep the reason under 500 characters.'),
});

function done<T>(result: ActionResult<T>): ActionResult<T> {
  if (result.ok) revalidatePath('/admin', 'layout');
  return result;
}

/** Every console write is checked and logged by the database (platform admin + AAL2). */
export async function setPlanAction(
  workspaceId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  return done(
    await runAction(async () => {
      await requirePlatformAdmin();
      const v = parseInput(planSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { error } = await supabase.rpc('platform_set_plan', {
        p_ws: id.parse(workspaceId),
        p_plan: v.plan,
        p_note: v.note,
      });
      if (error) throw error;
      return null;
    }),
  );
}

export async function suspendAction(
  workspaceId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  return done(
    await runAction(async () => {
      await requirePlatformAdmin();
      const v = parseInput(suspendSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { error } = await supabase.rpc('platform_suspend', {
        p_ws: id.parse(workspaceId),
        p_reason: v.reason,
      });
      if (error) throw error;
      return null;
    }),
  );
}

export async function unsuspendAction(workspaceId: string): Promise<ActionResult<null>> {
  return done(
    await runAction(async () => {
      await requirePlatformAdmin();
      const supabase = await createClient();
      const { error } = await supabase.rpc('platform_unsuspend', { p_ws: id.parse(workspaceId) });
      if (error) throw error;
      return null;
    }),
  );
}
