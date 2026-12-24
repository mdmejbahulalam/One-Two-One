import { describe, expect, it } from 'vitest';
import { navItems } from './nav';

describe('navItems', () => {
  it('shows Onboarding and Settings to owners and admins only', () => {
    const full = [
      'Home',
      'Clients',
      'Proposals',
      'Projects',
      'Approvals',
      'Invoices',
      'My tasks',
      'Timesheet',
      'Warnings',
      'Renewals',
      'Feedback',
      'Referrals',
      'Onboarding',
      'Settings',
    ];
    expect(navItems('acme', 'owner').map((i) => i.label)).toEqual(full);
    expect(navItems('acme', 'admin').map((i) => i.label)).toEqual(full);
    expect(navItems('acme', 'member').map((i) => i.label)).toEqual([
      'Home',
      'Clients',
      'Proposals',
      'Projects',
      'Approvals',
      'My tasks',
      'Timesheet',
      'Warnings',
      'Renewals',
      'Feedback',
      'Referrals',
    ]);
  });

  it('builds links inside the workspace', () => {
    expect(navItems('acme', 'owner').map((i) => i.href)).toEqual([
      '/app/acme/dashboard',
      '/app/acme/clients',
      '/app/acme/proposals',
      '/app/acme/projects',
      '/app/acme/approvals',
      '/app/acme/invoices',
      '/app/acme/tasks',
      '/app/acme/time',
      '/app/acme/warnings',
      '/app/acme/renewals',
      '/app/acme/feedback',
      '/app/acme/referrals',
      '/app/acme/onboarding/forms',
      '/app/acme/settings/general',
    ]);
  });
});
