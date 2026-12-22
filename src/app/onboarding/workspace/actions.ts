'use server';

import { redirect } from 'next/navigation';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { getUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { createWorkspaceSchema } from '@/lib/validation/workspace';

export async function createWorkspaceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let slug = '';
  const result = await runAction(async () => {
    const user = await getUser();
    if (!user) throw new AppError('UNAUTHENTICATED');
    const input = parseInput(createWorkspaceSchema, formData);
    const supabase = await createClient();
    const { data: workspaceId, error } = await supabase.rpc('create_workspace', {
      p_name: input.name,
      p_slug: input.slug,
      p_timezone: input.timezone,
      p_currency: input.currency,
    });
    if (error) {
      if (error.code === '23505') {
        throw new AppError('CONFLICT', 'That address is taken. Choose another.', {
          slug: ['That address is taken.'],
        });
      }
      throw error;
    }
    await audit({
      action: 'workspace.created',
      actorId: user.id,
      workspaceId,
      entityType: 'workspace',
      entityId: workspaceId,
    });
    slug = input.slug;
  });
  if (result.ok) redirect(`/app/${slug}/dashboard`);
  return result;
}
