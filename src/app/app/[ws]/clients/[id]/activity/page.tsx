import { History, Mail, MessageSquare, Phone, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { Timeline } from '@/components/ui/timeline';
import { getClientHub } from '@/features/clients/hub';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { addActivityAction } from '../../actions';
import { NoteForm } from '../note-form';

export const metadata: Metadata = { title: 'Activity' };

const ICONS = { call: Phone, meeting: Users, email: Mail, note: MessageSquare } as const;

export default async function ActivityPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/activity'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: activities }, members] = await Promise.all([
    supabase
      .from('activities')
      .select('id, kind, subject, body, occurred_at, actor_id, actor_kind, visibility')
      .eq('client_id', client.id)
      .order('occurred_at', { ascending: false })
      .limit(200),
    listMembers(ctx.workspace.id),
  ]);
  const name = new Map(members.map((m) => [m.id, m.name]));
  const tz = ctx.workspace.timezone;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="timeline-heading" className="flex flex-col gap-4">
        <h2 id="timeline-heading" className="text-lg font-semibold">
          Timeline
        </h2>
        {(activities ?? []).length === 0 ? (
          <EmptyState
            icon={History}
            title="No activity yet"
            description="Calls, meetings and changes show up here."
          />
        ) : (
          <Timeline
            items={(activities ?? []).map((a) => {
              const Icon = a.kind in ICONS ? ICONS[a.kind as keyof typeof ICONS] : History;
              const who =
                a.actor_kind === 'system'
                  ? 'System'
                  : a.actor_kind === 'client'
                    ? 'Client'
                    : (name.get(a.actor_id ?? '') ?? 'Team');
              return {
                id: a.id,
                icon: <Icon className="size-4" aria-hidden />,
                title: (
                  <span className="flex flex-wrap items-center gap-2">
                    {a.subject ?? a.kind.replace('_', ' ')}
                    {a.visibility === 'client' ? (
                      <Badge tone="info">Visible to client</Badge>
                    ) : null}
                  </span>
                ),
                meta: (
                  <>
                    {who} · <RelativeTime value={a.occurred_at} timeZone={tz} />
                  </>
                ),
                body: a.body ? <p className="whitespace-pre-wrap">{a.body}</p> : undefined,
              };
            })}
          />
        )}
      </section>
      <section aria-labelledby="log-heading" className="flex flex-col gap-4">
        <h2 id="log-heading" className="text-lg font-semibold">
          Log activity
        </h2>
        <NoteForm
          mode="activity"
          action={addActivityAction.bind(null, ctx.workspace.slug, client.id)}
        />
      </section>
    </div>
  );
}
