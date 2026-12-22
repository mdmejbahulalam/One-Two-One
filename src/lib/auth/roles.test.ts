import { describe, expect, it } from 'vitest';
import { ADMIN_ROLES, canManageMember, grantableRoles, hasRole, OWNER_ONLY } from './roles';

describe('role guard', () => {
  it('checks membership in the allowed list', () => {
    expect(hasRole('owner', ADMIN_ROLES)).toBe(true);
    expect(hasRole('admin', ADMIN_ROLES)).toBe(true);
    expect(hasRole('member', ADMIN_ROLES)).toBe(false);
    expect(hasRole('admin', OWNER_ONLY)).toBe(false);
    expect(hasRole(null, ADMIN_ROLES)).toBe(false);
    expect(hasRole(undefined, ['member'])).toBe(false);
  });

  it('never lets anyone grant owner', () => {
    expect(grantableRoles('owner')).toEqual(['admin', 'member']);
    expect(grantableRoles('admin')).toEqual(['admin', 'member']);
    expect(grantableRoles('member')).toEqual([]);
  });

  it('protects the owner row', () => {
    expect(canManageMember('owner', 'admin')).toBe(true);
    expect(canManageMember('admin', 'member')).toBe(true);
    expect(canManageMember('admin', 'owner')).toBe(false);
    expect(canManageMember('owner', 'owner')).toBe(false);
    expect(canManageMember('member', 'member')).toBe(false);
  });
});
