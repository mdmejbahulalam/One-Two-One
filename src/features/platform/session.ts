import 'server-only';
import type { User } from '@supabase/supabase-js';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

/**
 * The platform console is for people in `platform_admins`, signed in with two-factor.
 * Everyone else gets a 404 (the console's existence is not confirmed); an admin without
 * two-factor is sent to set it up or verify. The database checks again on every call.
 */
export const requirePlatformAdmin = cache(async (): Promise<User> => {
  const user = await requireUser('/admin');
  const supabase = await createClient();
  const { data } = await supabase.rpc('platform_access');
  if (data === 'mfa') redirect(`/mfa?next=${encodeURIComponent('/admin')}`);
  if (data !== 'ok') notFound();
  return user;
});

/** Suspended workspaces the signed-in user belongs to (one slug, or all). */
export async function mySuspensions(slug?: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('my_suspension', slug ? { p_slug: slug.toLowerCase() } : {});
  return data ?? [];
}
