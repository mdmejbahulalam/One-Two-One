'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { REFERRAL_STATUSES } from '@/lib/growth';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();
const status = z.enum(REFERRAL_STATUSES);

function done<T>(slug: string, result: ActionResult<T>): ActionResult<T> {
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

export async function setReferralStatusAction(
  slug: string,
  referralId: string,
  next: string,
): Promise<ActionResult<null>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await requireWorkspace(slug);
      requireRole(ctx, ADMIN_ROLES);
      const parsed = status.safeParse(next);
      if (!parsed.success) throw new AppError('VALIDATION');
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('referrals')
        .update({ status: parsed.data })
        .eq('id', id.parse(referralId))
        .select('id');
      if (error) throw error;
      if (!data.length) throw new AppError('NOT_FOUND');
      return null;
    }),
  );
}

/** Create a lead client from the referral and return its id. */
export async function convertReferralAction(
  slug: string,
  referralId: string,
): Promise<ActionResult<string>> {
  return done(
    slug,
    await runAction(async () => {
      const ctx = await requireWorkspace(slug);
      requireRole(ctx, ADMIN_ROLES);
      const supabase = await createClient();
      const { data, error } = await supabase.rpc('convert_referral', {
        p_referral: id.parse(referralId),
      });
      if (error) throw error;
      return data;
    }),
  );
}
