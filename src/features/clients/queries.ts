import 'server-only';
import { listMembers } from '@/features/workspace/members';
import { createClient } from '@/lib/supabase/server';
import { sanitizeSearch, type ClientFilters, type ClientStatus } from '@/lib/validation/clients';

export interface ClientListRow {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  status: ClientStatus;
  renewalDate: string | null;
  monthlyValueMinor: number;
  currency: string;
  decisionMaker: string | null;
  tags: { id: string; name: string }[];
  assignees: { id: string; name: string }[];
  createdAt: string;
}

function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Lists active (non-trashed) clients the caller can see, with filters. Row access is
 * enforced by RLS (members see only assigned clients); the workspace filter keeps a
 * multi-workspace user's results to the current workspace.
 * Search: full-text on the generated search_vector (name, website, industry) OR a
 * trigram-indexed substring match on the name, so partial words match too.
 */
export async function listClients(
  workspaceId: string,
  filters: ClientFilters,
  limit = 2000,
): Promise<ClientListRow[]> {
  const supabase = await createClient();
  const tagJoin = filters.tag ? 'client_tags!inner(tag_id)' : 'client_tags(tag_id)';
  const assigneeJoin = filters.assignee
    ? 'client_assignments!inner(user_id)'
    : 'client_assignments(user_id)';
  let q = supabase
    .from('clients')
    .select(
      `id, name, website, industry, status, renewal_date, monthly_value_minor, currency, created_at,
       decision_maker:contacts!clients_decision_maker_fk(full_name),
       ${tagJoin}, ${assigneeJoin}`,
    )
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .order('name')
    .limit(limit);

  const term = filters.q ? sanitizeSearch(filters.q) : '';
  if (term) {
    const words = term.split(' ').filter(Boolean).join(' & ');
    q = q.or(`search_vector.fts(simple).${words}:*,name.ilike.*${term}*`);
  }
  if (filters.status) q = q.eq('status', filters.status);
  if (filters.tag) q = q.eq('client_tags.tag_id', filters.tag);
  if (filters.assignee) q = q.eq('client_assignments.user_id', filters.assignee);
  if (filters.renewal) {
    const today = new Date();
    q = q
      .gte('renewal_date', addDays(today, 0))
      .lte('renewal_date', addDays(today, filters.renewal));
  }
  const { data, error } = await q;
  if (error) throw error;

  const [{ data: tags }, members] = await Promise.all([
    supabase.from('tags').select('id, name').eq('workspace_id', workspaceId),
    listMembers(workspaceId),
  ]);
  const tagName = new Map((tags ?? []).map((t) => [t.id, t.name]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));

  return data.map((c) => ({
    id: c.id,
    name: c.name,
    website: c.website,
    industry: c.industry,
    status: c.status,
    renewalDate: c.renewal_date,
    monthlyValueMinor: c.monthly_value_minor,
    currency: c.currency,
    decisionMaker: c.decision_maker?.full_name ?? null,
    tags: c.client_tags
      .map((t) => ({ id: t.tag_id, name: tagName.get(t.tag_id) ?? '' }))
      .filter((t) => t.name),
    assignees: c.client_assignments.map((a) => ({
      id: a.user_id,
      name: memberName.get(a.user_id) ?? 'Member',
    })),
    createdAt: c.created_at,
  }));
}
