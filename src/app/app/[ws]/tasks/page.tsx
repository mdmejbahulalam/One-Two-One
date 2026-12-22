import { ListChecks } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { listMyTasks, type MyTask } from '@/features/delivery/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate } from '@/lib/dates';
import {
  DUE_GROUP_LABELS,
  dueGroup,
  TASK_STATUS_LABELS,
  type DueGroup,
} from '@/lib/projects/schedule';

export const metadata: Metadata = { title: 'My tasks' };

const ORDER: DueGroup[] = ['overdue', 'today', 'this_week', 'later', 'no_date'];

export default async function MyTasksPage({ params }: PageProps<'/app/[ws]/tasks'>) {
  const { ws } = await params;
  await connection();
  const ctx = await requireWorkspace(ws);
  const tasks = await listMyTasks(ctx.workspace.id, ctx.user.id);
  const slug = ctx.workspace.slug;
  const now = new Date();
  const groups = new Map<DueGroup, MyTask[]>();
  for (const t of tasks) {
    const g = dueGroup(t.dueDate, ctx.workspace.timezone, now);
    groups.set(g, [...(groups.get(g) ?? []), t]);
  }
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">My tasks</h1>
        <p className="text-base text-fg-secondary">
          Open tasks you own, by due date ({ctx.workspace.timezone}).
        </p>
      </header>
      {tasks.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Nothing assigned to you"
          description="Tasks you own across all projects show up here."
        />
      ) : (
        ORDER.filter((g) => groups.has(g)).map((g) => (
          <section key={g} aria-labelledby={`group-${g}`} className="flex flex-col gap-2">
            <h2
              id={`group-${g}`}
              className={
                g === 'overdue' ? 'text-lg font-semibold text-danger' : 'text-lg font-semibold'
              }
            >
              {DUE_GROUP_LABELS[g]}{' '}
              <span className="num text-sm font-normal text-fg-muted">{groups.get(g)?.length}</span>
            </h2>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
              {(groups.get(g) ?? []).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 p-3">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      href={`/app/${slug}/projects/${t.projectId}/tasks/${t.id}`}
                      className="font-medium"
                    >
                      {t.title}
                    </Link>
                    <span className="text-sm text-fg-secondary">
                      {t.clientName} · {t.projectName}
                    </span>
                  </div>
                  {t.dueDate ? (
                    <span className="text-sm text-fg-muted">{formatDueDate(t.dueDate)}</span>
                  ) : null}
                  <StatusBadge status={t.status} label={TASK_STATUS_LABELS[t.status]} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
