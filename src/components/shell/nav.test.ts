import { describe, expect, it } from 'vitest';
import { navItems } from './nav';

describe('navItems', () => {
  it('shows Settings to owners and admins only', () => {
    expect(navItems('acme', 'owner').map((i) => i.label)).toEqual(['Home', 'Settings']);
    expect(navItems('acme', 'admin').map((i) => i.label)).toEqual(['Home', 'Settings']);
    expect(navItems('acme', 'member').map((i) => i.label)).toEqual(['Home']);
  });

  it('builds links inside the workspace', () => {
    expect(navItems('acme', 'owner')[1]?.href).toBe('/app/acme/settings/general');
  });
});
