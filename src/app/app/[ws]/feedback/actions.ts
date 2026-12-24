'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { feedbackAskSchema } from '@/lib/growth';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();

function done<T>(slug: string, result: ActionResult<T>): ActionResult<T> {
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

/** Ask a client for feedback. RLS: the caller must have access to the client. */
export async function askFeedbackAction(slug: string, input: unknown): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await requireWorkspace(slug);
      const v = parseInput(feedbackAskSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { error } = await supabase.from('feedback_requests').insert({
        workspace_id: ctx.workspace.id,
        client_id: v.client_id,
        question: v.question,
        requested_by: ctx.user.id,
      });
      if (error) {
        if (error.code === '23505')
          throw new AppError('VALIDATION', 'This client already has an open request.');
        throw error;
      }
      return null;
    }),
  );
}

/** Owner/admin: withdraw an unanswered request. */
export async function cancelFeedbackAction(
  slug: string,
  requestId: string,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await requireWorkspace(slug);
      requireRole(ctx, ADMIN_ROLES);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('feedback_requests')
        .delete()
        .eq('id', id.parse(requestId))
        .is('responded_at', null)
        .select('id');
      if (error) throw error;
      if (!data.length) throw new AppError('NOT_FOUND');
      return null;
    }),
  );
}
