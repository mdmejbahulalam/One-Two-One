import { StickyNote } from 'lucide-react';
import type { Metadata } from 'next';
import { MessageComposer, MessageList } from '@/components/scope/messages';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { loadThread } from '@/features/scope/messages';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { addInternalNoteAction } from '../../actions';
import { postTeamMessageAction } from '../../../scope-actions';
import { NoteForm } from '../note-form';

export const metadata: Metadata = { title: 'Messages' };

/**
 * The conversation with the client (team messages and internal notes in one thread;
 * internal ones never reach the portal) and the pinned internal notes.
 */
export default async function MessagesPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/messages'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: notes }, members, thread, { data: projects }] = await Promise.all([
    supabase
      .from('internal_notes')
      .select('id, body, author_id, created_at')
      .eq('client_id', client.id)
      .order('created_at', { ascending: false })
      .limit(200),
    listMembers(ctx.workspace.id),
    loadThread(client.id, { teamName: ctx.workspace.name, clientName: client.name }),
    supabase
      .from('projects')
      .select('id, name')
      .eq('client_id', client.id)
      .is('deleted_at', null)
      .order('created_at'),
  ]);
  const name = new Map(members.map((m) => [m.id, m.name]));
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="thread-heading" className="flex flex-col gap-4 lg:row-span-2">
        <h2 id="thread-heading" className="text-lg font-semibold">
          Conversation with {client.name}
        </h2>
        <MessageList
          messages={thread.map((m) => ({
            id: m.id,
            body: m.body,
            author: m.authorName,
            mine: m.authorId === ctx.user.id,
            internal: m.internal,
            project: m.project,
            when: <RelativeTime value={m.createdAt} timeZone={ctx.workspace.timezone} />,
          }))}
        />
        <MessageComposer
          allowInternal
          post={postTeamMessageAction.bind(null, ctx.workspace.slug, client.id)}
          projects={(projects ?? []).map((p) => ({ value: p.id, label: p.name }))}
        />
      </section>
      <section aria-labelledby="notes-heading" className="flex flex-col gap-4">
        <h2 id="notes-heading" className="text-lg font-semibold">
          Internal notes
        </h2>
        {(notes ?? []).length === 0 ? (
          <EmptyState
            icon={StickyNote}
            title="No internal notes"
            description="Notes here are for your team only. Clients never see them."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {(notes ?? []).map((n) => (
              <li key={n.id} className="rounded-lg border border-border-subtle p-3">
                <p className="text-sm text-fg-muted">
                  {name.get(n.author_id ?? '') ?? 'Team'} ·{' '}
                  <RelativeTime value={n.created_at} timeZone={ctx.workspace.timezone} />
                </p>
                <p className="whitespace-pre-wrap">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="add-note-heading" className="flex flex-col gap-4">
        <h2 id="add-note-heading" className="text-lg font-semibold">
          Add a note
        </h2>
        <NoteForm
          mode="internal"
          action={addInternalNoteAction.bind(null, ctx.workspace.slug, client.id)}
        />
      </section>
    </div>
  );
}
