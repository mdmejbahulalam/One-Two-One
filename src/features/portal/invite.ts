import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ensurePortalUser,
  portalSignInToken,
} from '@/features/workspace/invitations/portal-access';
import { publicEnv } from '@/lib/env';
import type { Database } from '@/lib/supabase/types';

/**
 * Gives a client contact portal access and returns a one-time sign-in link to `nextPath`.
 * portal_access is written with the member's own RLS client; only the Auth account and the
 * token use the service role (portal-access.ts). The link lands on /auth/confirm, which
 * verifies it on POST.
 */
export async function portalLinkForContact(input: {
  supabase: SupabaseClient<Database>;
  workspaceId: string;
  clientId: string;
  contact: { id: string; full_name: string; email: string };
  invitedBy: string;
  nextPath: string;
}): Promise<string> {
  const { supabase, contact } = input;
  const userId = await ensurePortalUser(contact.email, contact.full_name);
  const now = new Date().toISOString();
  const { data: access } = await supabase
    .from('portal_access')
    .select('id')
    .eq('contact_id', contact.id)
    .maybeSingle();
  const { error } = access
    ? await supabase
        .from('portal_access')
        .update({ user_id: userId, revoked_at: null, invited_at: now })
        .eq('id', access.id)
    : await supabase.from('portal_access').insert({
        client_id: input.clientId,
        workspace_id: input.workspaceId,
        contact_id: contact.id,
        user_id: userId,
        invited_at: now,
        created_by: input.invitedBy,
      });
  if (error) throw error;

  const tokenHash = await portalSignInToken(contact.email);
  const url = new URL('/auth/confirm', publicEnv().NEXT_PUBLIC_APP_URL);
  url.searchParams.set('token_hash', tokenHash);
  url.searchParams.set('type', 'magiclink');
  url.searchParams.set('next', input.nextPath);
  return url.toString();
}
