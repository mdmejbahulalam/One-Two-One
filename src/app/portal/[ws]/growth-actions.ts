'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requirePortal } from '@/features/portal/session';
import { parseInput, runAction } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { type ActionResult } from '@/lib/errors';
import { feedbackAnswerSchema, referralSchema } from '@/lib/growth';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();

function done<T>(slug: string, result: ActionResult<T>): ActionResult<T> {
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

/** The database checks that the caller is this client's portal user and answers once. */
export async function answerFeedbackAction(
  slug: string,
  requestId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      await requirePortal(slug);
      const v = parseInput(feedbackAnswerSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { error } = await supabase.rpc('answer_feedback', {
        p_request: id.parse(requestId),
        p_score: v.score,
        p_comment: v.comment ?? '',
      });
      if (error) throw error;
      return null;
    }),
  );
}

/** Refer a business to the agency. Workspace and client come from the session, never the form. */
export async function submitReferralAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await requirePortal(slug);
      await enforceRateLimit('portalComment', [await clientIp(), ctx.user.id]);
      const v = parseInput(referralSchema, input as Record<string, unknown>);
      const supabase = await createClient();
      const { error } = await supabase.from('referrals').insert({
        workspace_id: ctx.workspace.id,
        client_id: ctx.client.id,
        submitted_by: ctx.user.id,
        ...v,
      });
      if (error) throw error;
      return null;
    }),
  );
}
