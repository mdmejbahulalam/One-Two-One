import type { Metadata } from 'next';
import { isPlanId, PLANS } from '@/config/plans';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import {
  changeRoleAction,
  inviteMemberAction,
  removeMemberAction,
  revokeInvitationAction,
  transferOwnershipAction,
} from '../actions';
import { TeamManager, type InvitationRow, type MemberRow } from './team-manager';

export const metadata: Metadata = { title: 'Team' };

export default async function TeamPage({ params }: PageProps<'/app/[ws]/settings/team'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const id = ctx.workspace.id;
  const [{ data: memberships }, { data: invitations }, { data: subscription }] = await Promise.all([
    supabase
      .from('memberships')
      .select('user_id, role, created_at')
      .eq('workspace_id', id)
      .order('created_at'),
    supabase
      .from('invitations')
      .select('id, email, role, expires_at, created_at')
      .eq('workspace_id', id)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }),
    supabase.from('subscriptions').select('plan_id').eq('workspace_id', id).maybeSingle(),
  ]);
  const userIds = (memberships ?? []).map((m) => m.user_id);
  const { data: profiles } = userIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', userIds)
    : { data: [] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const members: MemberRow[] = (memberships ?? []).map((m) => {
    const p = byId.get(m.user_id);
    return {
      userId: m.user_id,
      role: m.role,
      joinedAt: m.created_at,
      name: p?.full_name || p?.email || 'Unknown',
      email: p?.email ?? '',
    };
  });
  const pending: InvitationRow[] = (invitations ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expires_at,
  }));
  const planId =
    subscription?.plan_id && isPlanId(subscription.plan_id) ? subscription.plan_id : 'free';
  const plan = PLANS[planId];
  const slug = ctx.workspace.slug;

  return (
    <TeamManager
      me={{ userId: ctx.user.id, role: ctx.role }}
      workspaceName={ctx.workspace.name}
      timeZone={ctx.workspace.timezone}
      members={members}
      invitations={pending}
      seats={{
        used: members.length + pending.length,
        limit: plan.limits.seats,
        planName: plan.name,
      }}
      actions={{
        invite: inviteMemberAction.bind(null, slug),
        revoke: revokeInvitationAction.bind(null, slug),
        changeRole: changeRoleAction.bind(null, slug),
        remove: removeMemberAction.bind(null, slug),
        transfer: transferOwnershipAction.bind(null, slug),
      }}
    />
  );
}
