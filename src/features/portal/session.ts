import 'server-only';
import type { User } from '@supabase/supabase-js';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export interface PortalContext {
  user: User;
  workspace: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    brandColor: string | null;
  };
  client: { id: string; name: string };
  contactId: string;
}

/**
 * Resolves `/portal/[ws]` for a signed-in client contact. The workspace and client come
 * from the slug plus the user's own active portal_access row (RLS), never from input.
 * Anyone else (team members included) gets a 404.
 */
export const requirePortal = cache(async (slug: string): Promise<PortalContext> => {
  const user = await requireUser(`/portal/${slug}`);
  const supabase = await createClient();
  const { data: ws } = await supabase
    .from('workspaces')
    .select('id, name, slug, timezone, brand_color')
    .eq('slug', slug.toLowerCase())
    .is('deleted_at', null)
    .maybeSingle();
  if (!ws) {
    // A suspended workspace is hidden by RLS; tell its own clients why.
    const { data: suspended } = await supabase.rpc('my_suspension', { p_slug: slug.toLowerCase() });
    if (suspended?.length) redirect(`/suspended/${slug.toLowerCase()}`);
    notFound();
  }
  const { data: access } = await supabase
    .from('portal_access')
    .select('client_id, contact_id, client:clients!inner(id, name, deleted_at)')
    .eq('user_id', user.id)
    .eq('workspace_id', ws.id)
    .is('revoked_at', null)
    .is('client.deleted_at', null)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (!access) notFound();
  return {
    user,
    workspace: {
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      timezone: ws.timezone,
      brandColor: ws.brand_color,
    },
    client: { id: access.client.id, name: access.client.name },
    contactId: access.contact_id,
  };
});
