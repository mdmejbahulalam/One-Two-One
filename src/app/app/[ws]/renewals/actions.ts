'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { renewalSchema } from '@/lib/growth';
import { toMinorUnits } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';

const id = z.uuid();

/** Owner/admin: the client renewed (date and value move forward) or did not (client ends). */
export async function recordRenewalAction(
  slug: string,
  clientId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const v = parseInput(renewalSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { data: client } = await supabase
      .from('clients')
      .select('currency')
      .eq('id', id.parse(clientId))
      .maybeSingle();
    if (!client) throw new AppError('NOT_FOUND');
    let value: number | null = null;
    if (v.outcome === 'renewed' && v.new_value !== null) {
      try {
        value = toMinorUnits(v.new_value, client.currency);
      } catch {
        throw new AppError('VALIDATION', undefined, { new_value: ['Enter an amount.'] });
      }
    }
    const { error } = await supabase.rpc('record_renewal', {
      p_client: clientId,
      p_outcome: v.outcome,
      p_note: v.note,
      ...(v.outcome === 'renewed' ? { p_new_date: v.new_date } : {}),
      ...(value === null ? {} : { p_new_value: value }),
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}
