import { describe, expect, it } from 'vitest';
import { navItems } from './nav';

describe('navItems', () => {
  it('shows Onboarding and Settings to owners and admins only', () => {
    const full = ['Home', 'Clients', 'Onboarding', 'Settings'];
    expect(navItems('acme', 'owner').map((i) => i.label)).toEqual(full);
    expect(navItems('acme', 'admin').map((i) => i.label)).toEqual(full);
    expect(navItems('acme', 'member').map((i) => i.label)).toEqual(['Home', 'Clients']);
  });

  it('builds links inside the workspace', () => {
    expect(navItems('acme', 'owner').map((i) => i.href)).toEqual([
      '/app/acme/dashboard',
      '/app/acme/clients',
      '/app/acme/onboarding/forms',
      '/app/acme/settings/general',
    ]);
  });
});
