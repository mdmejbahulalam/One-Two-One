import 'server-only';
import type { User } from '@supabase/supabase-js';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { AppError } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { hasRole, type MemberRole } from './roles';

/** The verified user for this request (validated with Supabase Auth), or null. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
});

/** Redirects to /login (preserving where the user was going) when signed out. */
export async function requireUser(next?: string): Promise<User> {
  const user = await getUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  return user;
}

export interface Assurance {
  current: 'aal1' | 'aal2';
  /** The user has a verified MFA factor. */
  enrolled: boolean;
}

export const getAssurance = cache(async (): Promise<Assurance> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return {
    current: data?.currentLevel === 'aal2' ? 'aal2' : 'aal1',
    enrolled: data?.nextLevel === 'aal2',
  };
});

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  brand_color: string | null;
  logo_path: string | null;
  require_mfa: boolean;
  owner_id: string;
  /** Set while an owner-requested deletion is in its 7-day grace period. */
  deletion_requested_at: string | null;
}

export interface WorkspaceContext {
  user: User;
  workspace: WorkspaceSummary;
  role: MemberRole;
  assurance: Assurance;
}

/**
 * Resolves the `[ws]` slug for the signed-in member. The workspace id is always derived
 * here from the slug plus membership, never taken from client input. Non-members (and
 * portal users) get a 404 so slugs of other agencies are not confirmed. Enforces the
 * workspace's "Require 2FA" setting.
 */
export const requireWorkspace = cache(async (slug: string): Promise<WorkspaceContext> => {
  const user = await requireUser(`/app/${slug}`);
  const supabase = await createClient();
  const { data: workspace } = await supabase
    .from('workspaces')
    .select(
      'id, name, slug, timezone, currency, brand_color, logo_path, require_mfa, owner_id, deletion_requested_at',
    )
    .eq('slug', slug.toLowerCase())
    .is('deleted_at', null)
    .maybeSingle();
  if (!workspace) {
    // A suspended workspace is hidden by RLS; tell its own members why.
    const { data: suspended } = await supabase.rpc('my_suspension', { p_slug: slug.toLowerCase() });
    if (suspended?.length) redirect(`/suspended/${slug.toLowerCase()}`);
    notFound();
  }
  const { data: membership } = await supabase
    .from('memberships')
    .select('role')
    .eq('workspace_id', workspace.id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership) notFound();

  const assurance = await getAssurance();
  if (workspace.require_mfa && assurance.current !== 'aal2') {
    redirect(`/mfa?next=${encodeURIComponent(`/app/${workspace.slug}`)}`);
  }
  return { user, workspace, role: membership.role, assurance };
});

/** For Server Actions: throws FORBIDDEN unless the member has one of `roles`. */
export function requireRole(ctx: WorkspaceContext, roles: readonly MemberRole[]): void {
  if (!hasRole(ctx.role, roles)) throw new AppError('FORBIDDEN');
}

/** Sensitive actions need AAL2 when the user has MFA enrolled (§9). */
export function requireRecentMfa(ctx: WorkspaceContext): void {
  if (ctx.assurance.enrolled && ctx.assurance.current !== 'aal2')
    throw new AppError('MFA_REQUIRED');
}
