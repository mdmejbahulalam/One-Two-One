import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings, ShieldCheck, Users } from 'lucide-react';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Home' };

export default async function DashboardPage({ params }: PageProps<'/app/[ws]/dashboard'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const base = `/app/${ctx.workspace.slug}`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const steps = [
    ...(admin
      ? [
          {
            href: `${base}/settings/team`,
            icon: Users,
            title: 'Invite your team',
            body: 'Add admins and members and choose what they can do.',
          },
          {
            href: `${base}/settings/branding`,
            icon: Settings,
            title: 'Add your branding',
            body: 'Upload your logo and pick a brand colour for client-facing pages.',
          },
        ]
      : []),
    {
      href: `/mfa?next=${encodeURIComponent(`${base}/dashboard`)}`,
      icon: ShieldCheck,
      title: 'Protect your account',
      body: 'Turn on two-factor authentication with an authenticator app.',
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-fg">Welcome to {ctx.workspace.name}</h1>
        <p className="text-base text-fg-secondary">Get your workspace ready.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              className="glass flex h-full flex-col gap-2 p-4 text-fg no-underline hover:border-border-strong"
            >
              <s.icon className="size-5 text-accent-text" aria-hidden />
              <span className="text-md font-medium">{s.title}</span>
              <span className="text-base text-fg-secondary">{s.body}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
