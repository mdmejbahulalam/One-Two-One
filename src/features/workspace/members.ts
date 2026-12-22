import 'server-only';
import { cache } from 'react';
import type { MemberRole } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';

export interface MemberOption {
  id: string;
  name: string;
  role: MemberRole;
}

/** The workspace's team, for assignee and owner pickers. Cached per request. */
export const listMembers = cache(async (workspaceId: string): Promise<MemberOption[]> => {
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from('memberships')
    .select('user_id, role')
    .eq('workspace_id', workspaceId);
  const ids = (memberships ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', ids)
    : { data: [] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || 'Member']));
  return (memberships ?? [])
    .map((m) => ({ id: m.user_id, role: m.role, name: byId.get(m.user_id) ?? 'Member' }))
    .sort((a, b) => a.name.localeCompare(b.name));
});
