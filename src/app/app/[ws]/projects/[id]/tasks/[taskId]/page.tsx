import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RelativeTime } from '@/components/ui/relative-time';
import { getTask } from '@/features/delivery/queries';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { formatBytes } from '@/lib/files/format';
import {
  addCommentAction,
  deleteTaskAction,
  saveChecklistAction,
  updateTaskAction,
  uploadAttachmentAction,
} from '../../../actions';
import { Checklist } from './checklist';
import { CommentForm } from './comment-form';
import { TaskFields } from './task-fields';
import { AttachmentUpload, DeleteTask } from './task-extras';

export const metadata: Metadata = { title: 'Task' };

export default async function TaskPage({
  params,
}: PageProps<'/app/[ws]/projects/[id]/tasks/[taskId]'>) {
  const { ws, id, taskId } = await params;
  const ctx = await requireWorkspace(ws);
  const [t, members] = await Promise.all([
    getTask(ctx.workspace.id, taskId),
    listMembers(ctx.workspace.id),
  ]);
  if (t.projectId !== id) notFound();
  const slug = ctx.workspace.slug;
  const name = (uid: string | null) => members.find((m) => m.id === uid)?.name ?? 'Client';
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={`/app/${slug}/projects/${t.projectId}`} className="text-sm">
          ← {t.projectName}
        </Link>
      </header>
      <TaskFields
        members={members.map((m) => ({ value: m.id, label: m.name }))}
        initial={{
          title: t.title,
          description: t.description ?? '',
          status: t.status,
          priority: t.priority,
          assignee_id: t.assigneeId ?? '',
          due_date: t.dueDate ?? '',
          visibility: t.visibility,
        }}
        save={updateTaskAction.bind(null, slug, t.id)}
      />

      <Checklist initial={t.checklist} save={saveChecklistAction.bind(null, slug, t.id)} />

      <section aria-labelledby="attachments-heading" className="flex flex-col gap-2">
        <h2 id="attachments-heading" className="text-lg font-semibold">
          Attachments
        </h2>
        {t.attachments.length ? (
          <ul className="flex flex-col gap-1">
            {t.attachments.map((f) => (
              <li key={f.id} className="text-base">
                <a href={`/api/files/${f.id}`}>{f.name}</a>{' '}
                <span className="text-sm text-fg-muted">{formatBytes(f.sizeBytes)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">No attachments.</p>
        )}
        <AttachmentUpload upload={uploadAttachmentAction.bind(null, slug, t.id)} />
      </section>

      <section aria-labelledby="comments-heading" className="flex flex-col gap-3">
        <h2 id="comments-heading" className="text-lg font-semibold">
          Comments
        </h2>
        {t.comments.length ? (
          <ol className="flex flex-col gap-3">
            {t.comments.map((c) => (
              <li key={c.id} className="rounded-lg border border-border-subtle p-3">
                <p className="text-sm text-fg-muted">
                  {name(c.authorId)} ·{' '}
                  <RelativeTime value={c.createdAt} timeZone={ctx.workspace.timezone} />
                  {c.visibility === 'client' ? ' · visible to client' : ''}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-base">{c.body}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-base text-fg-secondary">No comments yet.</p>
        )}
        <CommentForm add={addCommentAction.bind(null, slug, t.id)} />
      </section>

      <DeleteTask title={t.title} remove={deleteTaskAction.bind(null, slug, t.id)} />
    </div>
  );
}
