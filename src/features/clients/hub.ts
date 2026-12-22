import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { listMembers } from '@/features/workspace/members';
import { createClient } from '@/lib/supabase/server';
import type { ClientStatus } from '@/lib/validation/clients';

export interface ClientHub {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  status: ClientStatus;
  renewalDate: string | null;
  monthlyValueMinor: number;
  currency: string;
  createdAt: string;
  decisionMaker: { id: string; name: string } | null;
  assignees: { id: string; name: string }[];
  tags: { id: string; name: string }[];
}

/**
 * One client for the hub pages (layout and tabs share this per request). RLS decides
 * visibility; a client from another workspace, a trashed client or one a member is not
 * assigned to is a 404.
 */
export const getClientHub = cache(async (workspaceId: string, clientId: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase
    .from('clients')
    .select(
      `id, name, website, industry, status, renewal_date, monthly_value_minor, currency, created_at,
       decision_maker:contacts!clients_decision_maker_fk(id, full_name),
       client_tags(tag:tags(id, name)), client_assignments(user_id)`,
    )
    .eq('id', clientId)
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .maybeSingle();
  if (!c) notFound();
  const members = await listMembers(workspaceId);
  const name = new Map(members.map((m) => [m.id, m.name]));
  const hub: ClientHub = {
    id: c.id,
    name: c.name,
    website: c.website,
    industry: c.industry,
    status: c.status,
    renewalDate: c.renewal_date,
    monthlyValueMinor: c.monthly_value_minor,
    currency: c.currency,
    createdAt: c.created_at,
    decisionMaker: c.decision_maker
      ? { id: c.decision_maker.id, name: c.decision_maker.full_name }
      : null,
    assignees: c.client_assignments.map((a) => ({
      id: a.user_id,
      name: name.get(a.user_id) ?? 'Member',
    })),
    tags: c.client_tags.map((t) => ({ id: t.tag.id, name: t.tag.name })),
  };
  return hub;
});

export interface ProgressData {
  checklistItems: { required: boolean; done_at: string | null }[];
  responses: { status: 'draft' | 'submitted' }[];
  fileRequests: { status: 'open' | 'fulfilled' | 'cancelled' }[];
}

/** Inputs for onboarding progress for one client (works for team and portal callers). */
export async function getProgressData(clientId: string): Promise<ProgressData> {
  const supabase = await createClient();
  const [items, responses, requests] = await Promise.all([
    supabase.from('checklist_items').select('required, done_at').eq('client_id', clientId),
    supabase.from('form_responses').select('status').eq('client_id', clientId),
    supabase.from('file_requests').select('status').eq('client_id', clientId),
  ]);
  return {
    checklistItems: items.data ?? [],
    responses: responses.data ?? [],
    fileRequests: requests.data ?? [],
  };
}
