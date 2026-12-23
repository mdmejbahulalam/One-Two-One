import { Bell } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CursorPager } from '@/components/ui/cursor-pager';
import { EmptyState } from '@/components/ui/states';
import { listNotifications } from '@/features/notifications/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { PAGE_SIZE } from '@/lib/pagination';
import { cn } from '@/lib/utils';
import { markReadAction } from './actions';
import { MarkAllRead, NotificationItem } from './notification-list';

export const metadata: Metadata = { title: 'Notifications' };

export default async function NotificationsPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/notifications'>) {
  const { ws } = await params;
  const { filter, before } = await searchParams;
  const ctx = await requireWorkspace(ws);
  const unreadOnly = filter === 'unread';
  const page = await listNotifications(ctx.workspace.id, {
    unreadOnly,
    before,
    limit: PAGE_SIZE + 1,
  });
  const rows = page.slice(0, PAGE_SIZE);
  const oldest = page.length > PAGE_SIZE ? rows.at(-1) : undefined;
  const base = `/app/${ctx.workspace.slug}/notifications${unreadOnly ? '?filter=unread' : ''}`;
  const sep = unreadOnly ? '&' : '?';
  const slug = ctx.workspace.slug;
  const hasUnread = rows.some((n) => !n.readAt);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Notifications</h1>
          <p className="text-base text-fg-secondary">
            <Link href={`/app/${slug}/settings/notifications`}>Choose what you are told about</Link>
          </p>
        </div>
        {hasUnread ? <MarkAllRead markAll={markReadAction.bind(null, slug, null)} /> : null}
      </header>
      <nav aria-label="Filter notifications" className="flex gap-2">
        {[
          { key: 'all', label: 'All', href: `/app/${slug}/notifications` },
          { key: 'unread', label: 'Unread', href: `/app/${slug}/notifications?filter=unread` },
        ].map((f) => {
          const current = (f.key === 'unread') === unreadOnly;
          return (
            <Link
              key={f.key}
              href={f.href}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'rounded-full border border-border-subtle px-3 py-1 text-sm no-underline',
                current ? 'bg-accent-soft text-accent-text' : 'text-fg-secondary hover:bg-hover',
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>
      {rows.length ? (
        <ul
          className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised"
          data-testid="notifications"
        >
          {rows.map((n) => (
            <NotificationItem
              key={n.id}
              notification={n}
              timeZone={ctx.workspace.timezone}
              markRead={markReadAction.bind(null, slug, n.id)}
            />
          ))}
        </ul>
      ) : null}
      {rows.length ? (
        <CursorPager
          label="Notifications"
          first={typeof before === 'string' ? base : null}
          next={oldest ? `${base}${sep}before=${encodeURIComponent(oldest.createdAt)}` : null}
        />
      ) : (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? 'You are all caught up' : 'No notifications yet'}
          description="Assignments, client decisions, messages and invoice updates show up here."
        />
      )}
    </div>
  );
}
