import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

/** Sends a signed-in user to their first workspace, or to create one. */
export default async function AppIndex() {
  const user = await requireUser('/app');
  const supabase = await createClient();
  const { data } = await supabase
    .from('memberships')
    .select('created_at, workspace:workspaces!inner(slug, deleted_at)')
    .eq('user_id', user.id)
    .is('workspace.deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(1);
  const first = data?.[0];
  redirect(first ? `/app/${first.workspace.slug}/dashboard` : '/onboarding/workspace');
}
