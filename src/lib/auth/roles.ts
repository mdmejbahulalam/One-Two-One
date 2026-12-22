import type { Database } from '@/lib/supabase/types';

export type MemberRole = Database['public']['Enums']['member_role'];

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};

/** Role guard used by requireRole and by UI to decide what to render. */
export function hasRole(
  role: MemberRole | null | undefined,
  allowed: readonly MemberRole[],
): boolean {
  return role != null && allowed.includes(role);
}

export const ADMIN_ROLES = ['owner', 'admin'] as const satisfies readonly MemberRole[];
export const ALL_ROLES = ['owner', 'admin', 'member'] as const satisfies readonly MemberRole[];
export const OWNER_ONLY = ['owner'] as const satisfies readonly MemberRole[];

/** Roles an inviter may grant. Nobody is invited as owner; ownership is transferred. */
export function grantableRoles(inviter: MemberRole): MemberRole[] {
  return hasRole(inviter, ADMIN_ROLES) ? ['admin', 'member'] : [];
}

/** Whether `actor` may change or remove `target` (the owner row is never editable this way). */
export function canManageMember(actor: MemberRole, target: MemberRole): boolean {
  return hasRole(actor, ADMIN_ROLES) && target !== 'owner';
}
