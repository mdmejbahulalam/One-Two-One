'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { getUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { INVITE_TOKEN_PATTERN } from '@/lib/invitations/token';
import { createClient } from '@/lib/supabase/server';

export async function acceptInvitationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let slug = '';
  const result = await runAction(async () => {
    const user = await getUser();
    if (!user) throw new AppError('UNAUTHENTICATED');
    const { token } = parseInput(
      z.strictObject({ token: z.string().regex(INVITE_TOKEN_PATTERN) }),
      formData,
    );
    const supabase = await createClient();
    // The RPC checks the hash, expiry, single use and that the invite is for this email.
    const { data: workspaceId, error } = await supabase.rpc('accept_invitation', {
      p_token: token,
    });
    if (error) throw error;
    const { data: ws } = await supabase
      .from('workspaces')
      .select('slug')
      .eq('id', workspaceId)
      .single();
    if (!ws) throw new AppError('NOT_FOUND');
    slug = ws.slug;
  });
  if (result.ok) redirect(`/app/${slug}/dashboard`);
  return result;
}
