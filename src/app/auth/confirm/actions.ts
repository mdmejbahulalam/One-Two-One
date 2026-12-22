'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';

const input = z.object({
  token_hash: z.string().min(10).max(200),
  type: z.literal('magiclink'),
  next: z.string().optional(),
});

/**
 * Verifies a one-time sign-in link and sets the session cookie. A POST from the confirm
 * page (not the GET of the link itself), so link scanners in mail clients cannot use up
 * the token, and no state changes on GET.
 */
export async function confirmLinkAction(formData: FormData): Promise<void> {
  const parsed = input.safeParse({
    token_hash: formData.get('token_hash'),
    type: formData.get('type'),
    next: formData.get('next') ?? undefined,
  });
  if (!parsed.success) redirect('/auth/confirm?error=link');
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: parsed.data.token_hash,
    type: 'magiclink',
  });
  if (error || !data.user) redirect('/auth/confirm?error=link');
  await audit({ action: 'auth.sign_in', actorId: data.user.id, after: { method: 'magic_link' } });
  redirect(safeNextPath(parsed.data.next, '/portal'));
}
