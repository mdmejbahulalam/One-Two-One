import 'server-only';
import { createClient } from '@/lib/supabase/server';

export interface NotificationRow {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

/** The signed-in user's notifications in a workspace (RLS: user_id = auth.uid()). */
export async function listNotifications(
  workspaceId: string,
  opts: { unreadOnly?: boolean; limit?: number; before?: unknown } = {},
): Promise<NotificationRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from('notifications')
    .select('id, kind, title, body, link_path, read_at, created_at')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.unreadOnly) q = q.is('read_at', null);
  if (typeof opts.before === 'string' && !Number.isNaN(Date.parse(opts.before)))
    q = q.lt('created_at', opts.before);
  const { data, error } = await q;
  if (error) throw error;
  return data.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    link: n.link_path,
    readAt: n.read_at,
    createdAt: n.created_at,
  }));
}

export async function unreadCount(workspaceId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', workspaceId)
    .is('read_at', null);
  return count ?? 0;
}
