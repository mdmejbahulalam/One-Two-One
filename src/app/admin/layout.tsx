import type { Metadata } from 'next';
import Link from 'next/link';
import { signOutAction } from '@/app/(auth)/actions';
import { PageTabs } from '@/components/shell/page-tabs';
import { Button } from '@/components/ui/button';
import { requirePlatformAdmin } from '@/features/platform/session';

export const metadata: Metadata = {
  title: { template: '%s · Platform admin', default: 'Platform admin' },
};

/** Console for the people who run One Two One. Outside every workspace. */
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const user = await requirePlatformAdmin();
  const tabs = [
    { label: 'Overview', href: '/admin' },
    { label: 'Workspaces', href: '/admin/workspaces' },
    { label: 'Users', href: '/admin/users' },
    { label: 'Log', href: '/admin/log' },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/admin" className="font-semibold text-fg">
              One Two One · Platform admin
            </Link>
            <div className="flex items-center gap-3 text-sm text-fg-secondary">
              <span>{user.email}</span>
              <form action={signOutAction}>
                <Button type="submit" variant="ghost" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </div>
          <PageTabs tabs={tabs} label="Platform admin" />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
