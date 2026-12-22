import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { AppError } from '@/lib/errors';

/*
 * Portal invitations for client contacts. The service role is needed (spec §5.2:
 * invitations) because a contact has no account yet: creating the auth user and issuing a
 * one-time sign-in link are Auth admin operations. Tenancy is re-checked by the CALLER
 * before these run: the contact is read with the agency member's own RLS client (so it
 * belongs to a client they can access), and portal_access is written with that same RLS
 * client. These helpers never read or write tenant tables.
 */

/** Returns the auth user id for this email, creating a confirmed account if needed. */
export async function ensurePortalUser(email: string, fullName: string): Promise<string> {
  // Service role: create/find the contact's auth account (invitation flow, see above).
  const admin = createAdminClient();
  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (created.data.user) return created.data.user.id;

  // Already registered: find the existing account by email.
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    const match = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match.id;
    if (data.users.length < 200) break;
  }
  throw new AppError('INTERNAL');
}

/**
 * One-time sign-in link for a portal user. Returns the hashed token for our own
 * /auth/confirm route, which verifies it server-side and sets the session cookie, so the
 * link works with cookie (PKCE/SSR) sessions. Supabase's link expiry applies.
 */
export async function portalSignInToken(email: string): Promise<string> {
  // Service role: generate a magic-link token without sending Supabase's own email
  // (the app sends a branded email through its email adapter).
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !data.properties.hashed_token) throw new AppError('INTERNAL');
  return data.properties.hashed_token;
}
