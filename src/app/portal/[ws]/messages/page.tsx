import type { Metadata } from 'next';
import { MessageComposer, MessageList } from '@/components/scope/messages';
import { RelativeTime } from '@/components/ui/relative-time';
import { requirePortal } from '@/features/portal/session';
import { loadThread } from '@/features/scope/messages';
import { createClient } from '@/lib/supabase/server';
import { postPortalMessageAction } from '../scope-actions';

export const metadata: Metadata = { title: 'Messages' };

export default async function PortalMessages({ params }: PageProps<'/portal/[ws]/messages'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  const [thread, { data: projects }] = await Promise.all([
    loadThread(ctx.client.id, { teamName: ctx.workspace.name, clientName: ctx.client.name }),
    supabase.from('projects').select('id, name').eq('client_id', ctx.client.id).order('created_at'),
  ]);
  return (
    <>
      <section aria-labelledby="messages-heading" className="flex flex-col gap-4">
        <h1 id="messages-heading" className="text-xl font-semibold">
          Messages with {ctx.workspace.name}
        </h1>
        <MessageList
          messages={thread.map((m) => ({
            id: m.id,
            body: m.body,
            author: m.authorName,
            mine: m.authorId === ctx.user.id,
            internal: false,
            project: m.project,
            when: <RelativeTime value={m.createdAt} timeZone={ctx.workspace.timezone} />,
          }))}
        />
      </section>
      <section aria-labelledby="compose-heading" className="flex flex-col gap-3">
        <h2 id="compose-heading" className="text-lg font-semibold">
          Write to the team
        </h2>
        <MessageComposer
          post={postPortalMessageAction.bind(null, ctx.workspace.slug)}
          projects={(projects ?? []).map((p) => ({ value: p.id, label: p.name }))}
        />
      </section>
    </>
  );
}
