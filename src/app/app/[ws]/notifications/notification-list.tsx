'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { RelativeTime } from '@/components/ui/relative-time';
import { toast } from '@/components/ui/toast';
import type { NotificationRow } from '@/features/notifications/queries';
import type { ActionResult } from '@/lib/errors';
import { cn } from '@/lib/utils';

type Run = () => Promise<ActionResult<null>>;

export function MarkAllRead({ markAll }: { markAll: Run }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await markAll();
          if (r.ok) router.refresh();
          else toast.error(r.error.message);
        });
      }}
    >
      Mark all as read
    </Button>
  );
}

export function NotificationItem({
  notification: n,
  timeZone,
  markRead,
}: {
  notification: NotificationRow;
  timeZone: string;
  markRead: Run;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = !n.readAt;
  return (
    <li className={cn('flex flex-wrap items-start gap-3 p-3', unread && 'bg-accent-soft/40')}>
      <span
        aria-hidden
        className={cn('mt-2 size-2 shrink-0 rounded-full', unread ? 'bg-accent' : 'bg-transparent')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {n.link ? (
          <Link
            href={n.link}
            className="font-medium"
            onClick={() => {
              if (unread) void markRead();
            }}
          >
            {n.title}
          </Link>
        ) : (
          <span className="font-medium">{n.title}</span>
        )}
        {n.body ? <span className="text-base text-fg-secondary">{n.body}</span> : null}
        <span className="text-sm text-fg-muted">
          <RelativeTime value={n.createdAt} timeZone={timeZone} />
          {unread ? <span className="sr-only"> · unread</span> : null}
        </span>
      </div>
      {unread ? (
        <Button
          size="sm"
          variant="ghost"
          loading={pending}
          onClick={() => {
            start(async () => {
              const r = await markRead();
              if (r.ok) router.refresh();
            });
          }}
        >
          Mark as read<span className="sr-only">: {n.title}</span>
        </Button>
      ) : null}
    </li>
  );
}
