'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Unread count for the signed-in user in this workspace. Realtime pushes changes to the
 * user's own notification rows (RLS and the user_id filter); the count is then re-read.
 */
export function NotificationBell({
  slug,
  workspaceId,
  userId,
  initialUnread,
}: {
  slug: string;
  workspaceId: string;
  userId: string;
  initialUnread: number;
}) {
  const [unread, setUnread] = useState(initialUnread);
  useEffect(() => {
    const supabase = createClient();
    const refresh = async () => {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspaceId)
        .is('read_at', null);
      if (count !== null) setUnread(count);
    };
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => {
          void refresh();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, workspaceId]);
  const label = unread ? `Notifications, ${String(unread)} unread` : 'Notifications';
  return (
    <Link
      href={`/app/${slug}/notifications`}
      aria-label={label}
      data-testid="notification-bell"
      className="relative grid size-9 place-items-center rounded-full text-fg-secondary no-underline hover:bg-hover"
    >
      <Bell className="size-5" aria-hidden />
      {unread ? (
        <span
          aria-hidden
          className="num absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-danger-solid px-1 text-center text-xs leading-5 text-on-danger-solid"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}
