import { hasRole, type MemberRole } from '@/lib/auth/roles';

export type NavIcon =
  | 'home'
  | 'clients'
  | 'proposals'
  | 'projects'
  | 'approvals'
  | 'invoices'
  | 'tasks'
  | 'time'
  | 'warnings'
  | 'renewals'
  | 'feedback'
  | 'referrals'
  | 'onboarding'
  | 'settings';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
}

/**
 * Sidebar entries. Only modules that exist are listed (no dead links); each later
 * phase adds its own entry here.
 */
export function navItems(slug: string, role: MemberRole): NavItem[] {
  const base = `/app/${slug}`;
  const items: NavItem[] = [
    { label: 'Home', href: `${base}/dashboard`, icon: 'home' },
    { label: 'Clients', href: `${base}/clients`, icon: 'clients' },
    { label: 'Proposals', href: `${base}/proposals`, icon: 'proposals' },
    { label: 'Projects', href: `${base}/projects`, icon: 'projects' },
    { label: 'Approvals', href: `${base}/approvals`, icon: 'approvals' },
    { label: 'My tasks', href: `${base}/tasks`, icon: 'tasks' },
    { label: 'Timesheet', href: `${base}/time`, icon: 'time' },
    { label: 'Warnings', href: `${base}/warnings`, icon: 'warnings' },
    { label: 'Renewals', href: `${base}/renewals`, icon: 'renewals' },
    { label: 'Feedback', href: `${base}/feedback`, icon: 'feedback' },
    { label: 'Referrals', href: `${base}/referrals`, icon: 'referrals' },
  ];
  if (hasRole(role, ['owner', 'admin'])) {
    items.splice(5, 0, { label: 'Invoices', href: `${base}/invoices`, icon: 'invoices' });
    items.push({ label: 'Onboarding', href: `${base}/onboarding/forms`, icon: 'onboarding' });
    items.push({ label: 'Settings', href: `${base}/settings/general`, icon: 'settings' });
  }
  return items;
}

export function settingsTabs(slug: string, role: MemberRole): { label: string; href: string }[] {
  const base = `/app/${slug}/settings`;
  const notifications = { label: 'Notifications', href: `${base}/notifications` };
  if (!hasRole(role, ['owner', 'admin'])) return [notifications];
  return [
    { label: 'General', href: `${base}/general` },
    { label: 'Branding', href: `${base}/branding` },
    { label: 'Team', href: `${base}/team` },
    { label: 'Rates', href: `${base}/rates` },
    { label: 'Warnings', href: `${base}/warnings` },
    { label: 'Security', href: `${base}/security` },
    notifications,
    { label: 'Audit log', href: `${base}/audit-log` },
    { label: 'Data', href: `${base}/data` },
    ...(role === 'owner' ? [{ label: 'Billing', href: `${base}/billing` }] : []),
    { label: 'Trash', href: `${base}/trash` },
  ];
}
