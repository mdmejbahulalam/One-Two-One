import 'server-only';
import { createClient } from '@/lib/supabase/server';

export interface ThreadRow {
  id: string;
  body: string;
  authorId: string | null;
  authorName: string;
  authorKind: 'member' | 'client' | 'system';
  internal: boolean;
  project: string | null;
  createdAt: string;
}

/**
 * The message thread for a client, oldest first. RLS decides what the caller sees:
 * portal users never receive internal messages, whatever this query asks for.
 */
export async function loadThread(
  clientId: string,
  opts: { teamName: string; clientName: string },
): Promise<ThreadRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('messages')
    .select('id, body, author_id, author_kind, visibility, created_at, project:projects(name)')
    .eq('client_id', clientId)
    .order('created_at')
    .limit(500);
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.author_id).filter((v): v is string => v !== null))];
  const { data: profiles } = ids.length
    ? await supabase.from('profiles').select('id, full_name').in('id', ids)
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    authorId: r.author_id,
    authorName:
      (r.author_id ? names.get(r.author_id) : undefined) ||
      (r.author_kind === 'client' ? opts.clientName : opts.teamName),
    authorKind: r.author_kind,
    internal: r.visibility === 'internal',
    project: r.project?.name ?? null,
    createdAt: r.created_at,
  }));
}
