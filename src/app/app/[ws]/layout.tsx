import Link from 'next/link';
import { signOutAction } from '@/app/(auth)/actions';
import { PlanLimitDialog } from '@/components/billing/plan-limit-dialog';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { RunningTimer } from '@/components/time/running-timer';
import { getRunningTimer } from '@/features/time/queries';
import { stopTimerAction } from './time/actions';
import { AppShell } from '@/components/shell/app-shell';
import { navItems, settingsTabs } from '@/components/shell/nav';
import type { PaletteCommand } from '@/components/ui/command-palette';
import { unreadCount } from '@/features/notifications/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';

export default async function WorkspaceLayout({ children, params }: LayoutProps<'/app/[ws]'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [{ data: memberships }, { data: profile }, unread] = await Promise.all([
    supabase
      .from('memberships')
      .select('workspace:workspaces!inner(name, slug, deleted_at)')
      .eq('user_id', ctx.user.id)
      .is('workspace.deleted_at', null)
      .order('created_at', { ascending: true }),
    supabase.from('profiles').select('full_name').eq('id', ctx.user.id).maybeSingle(),
    unreadCount(ctx.workspace.id),
  ]);
  const workspaces = (memberships ?? []).map((m) => ({
    name: m.workspace.name,
    slug: m.workspace.slug,
  }));
  const slug = ctx.workspace.slug;
  const nav = navItems(slug, ctx.role);
  const commands: PaletteCommand[] = [
    ...nav.map((n) => ({ id: n.href, label: n.label, group: 'Go to', href: n.href })),
    ...settingsTabs(slug, ctx.role).map((t) => ({
      id: t.href,
      label: `Settings: ${t.label}`,
      group: 'Settings',
      href: t.href,
      keywords: ['settings'],
    })),
    {
      id: 'mfa',
      label: 'Two-factor authentication',
      group: 'Account',
      href: `/mfa?next=${encodeURIComponent(`/app/${slug}/dashboard`)}`,
    },
    ...workspaces
      .filter((w) => w.slug !== slug)
      .map((w) => ({
        id: `ws-${w.slug}`,
        label: `Switch to ${w.name}`,
        group: 'Workspaces',
        href: `/app/${w.slug}/dashboard`,
      })),
  ];
  const email = ctx.user.email ?? '';
  const timer = await getRunningTimer(ctx.workspace.id, ctx.user.id);
  return (
    <AppShell
      workspace={{ name: ctx.workspace.name, slug }}
      workspaces={workspaces}
      user={{ name: profile?.full_name || email, email }}
      nav={nav}
      commands={commands}
      signOut={signOutAction}
      bell={
        <>
          {timer?.startedAt ? (
            <RunningTimer
              href={
                timer.taskId
                  ? `/app/${slug}/projects/${timer.projectId}/tasks/${timer.taskId}`
                  : `/app/${slug}/time`
              }
              label={timer.taskTitle ?? timer.projectName}
              startedAt={timer.startedAt}
              stop={stopTimerAction.bind(null, slug)}
            />
          ) : null}
          <NotificationBell
            slug={slug}
            workspaceId={ctx.workspace.id}
            userId={ctx.user.id}
            initialUnread={unread}
          />
        </>
      }
    >
      {ctx.workspace.deletion_requested_at ? (
        <p
          role="status"
          data-testid="deletion-banner"
          className="mb-4 rounded-md border border-danger-solid/40 bg-danger-bg px-3 py-2 text-base text-danger"
        >
          This workspace is scheduled for deletion on{' '}
          {formatDateTime(
            new Date(new Date(ctx.workspace.deletion_requested_at).getTime() + 7 * 86_400_000),
            ctx.workspace.timezone,
          )}
          .{' '}
          {ctx.role === 'owner' ? (
            <Link href={`/app/${slug}/settings/data`}>Cancel deletion</Link>
          ) : (
            'Ask the owner if this is a mistake.'
          )}
        </p>
      ) : null}
      {children}
      <PlanLimitDialog slug={slug} isOwner={ctx.role === 'owner'} />
    </AppShell>
  );
}
