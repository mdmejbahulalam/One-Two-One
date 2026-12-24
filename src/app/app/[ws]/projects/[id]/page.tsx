import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { getProject } from '@/features/delivery/queries';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate } from '@/lib/dates';
import { formatMoney, fromMinorUnits } from '@/lib/money';
import { cn } from '@/lib/utils';
import { PROJECT_STATUS_LABELS } from '@/lib/validation/delivery';
import {
  addMilestoneAction,
  createDeliverableAction,
  createTaskAction,
  moveTaskAction,
  reviewDeliverableAction,
  shareDeliverableAction,
  submitForQcAction,
  updateProjectAction,
  updateTaskAction,
} from '../actions';
import { BoardView } from './board-view';
import { DeliverablesView } from './deliverables-view';
import { ListView } from './list-view';
import { ProjectTime } from './project-time';
import { ProjectSettings } from './project-settings';

export const metadata: Metadata = { title: 'Project' };

const VIEWS = [
  { id: 'list', label: 'List' },
  { id: 'board', label: 'Board' },
  { id: 'deliverables', label: 'Deliverables' },
  { id: 'time', label: 'Time' },
] as const;

export default async function ProjectPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/projects/[id]'>) {
  const { ws, id } = await params;
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.id === sp.view)?.id ?? 'list';
  const ctx = await requireWorkspace(ws);
  const [p, members] = await Promise.all([
    getProject(ctx.workspace.id, id),
    listMembers(ctx.workspace.id),
  ]);
  const slug = ctx.workspace.slug;
  const done = p.tasks.filter((t) => t.status === 'done').length;
  const percent = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0;
  const base = `/app/${slug}/projects/${p.id}`;
  const memberOptions = members.map((m) => ({ value: m.id, label: m.name }));
  const tasks = p.tasks.map((t) => ({ ...t, href: `${base}/tasks/${t.id}` }));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Link href={`/app/${slug}/clients/${p.clientId}/projects`} className="text-sm">
          ← {p.clientName}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{p.name}</h1>
          <StatusBadge status={p.status} label={PROJECT_STATUS_LABELS[p.status]} />
          <ProjectSettings
            currency={p.currency}
            initial={{
              name: p.name,
              description: p.description ?? '',
              status: p.status,
              start_date: p.startDate ?? '',
              end_date: p.endDate ?? '',
              budget: p.budgetMinor === null ? '' : fromMinorUnits(p.budgetMinor, p.currency),
            }}
            save={updateProjectAction.bind(null, slug, p.id)}
          />
        </div>
        <dl className="grid gap-3 text-base sm:grid-cols-4">
          <div>
            <dt className="text-sm text-fg-muted">Client</dt>
            <dd>
              <Link href={`/app/${slug}/clients/${p.clientId}`}>{p.clientName}</Link>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">Dates</dt>
            <dd>
              {p.startDate ? formatDueDate(p.startDate) : '—'} →{' '}
              {p.endDate ? formatDueDate(p.endDate) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">Budget</dt>
            <dd className="num">
              {p.budgetMinor === null ? '—' : formatMoney(p.budgetMinor, p.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-muted">Progress</dt>
            <dd className="flex items-center gap-2">
              <ProgressBar value={percent} label="Project progress" />
              <span className="num text-sm" data-testid="project-progress">
                {done}/{p.tasks.length}
              </span>
            </dd>
          </div>
        </dl>
        {p.proposalId ? (
          <p className="text-sm text-fg-secondary">
            Started from{' '}
            <Link href={`/app/${slug}/proposals/${p.proposalId}`}>an accepted proposal</Link>.
          </p>
        ) : null}
      </header>

      <nav aria-label="Project views" className="flex gap-1 border-b border-border-subtle">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={v.id === 'list' ? base : `${base}?view=${v.id}`}
            aria-current={view === v.id ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-base no-underline',
              view === v.id
                ? 'border-accent font-medium text-fg'
                : 'border-transparent text-fg-secondary',
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {view === 'list' ? (
        <ListView
          milestones={p.milestones}
          tasks={tasks}
          members={memberOptions}
          createTask={createTaskAction.bind(null, slug, p.id)}
          addMilestone={addMilestoneAction.bind(null, slug, p.id)}
          updateTask={updateTaskAction.bind(null, slug)}
        />
      ) : view === 'board' ? (
        <BoardView tasks={tasks} members={memberOptions} move={moveTaskAction.bind(null, slug)} />
      ) : view === 'time' ? (
        <ProjectTime
          workspaceId={ctx.workspace.id}
          slug={slug}
          projectId={p.id}
          currency={p.currency}
          budgetMinor={p.budgetMinor}
          hourlyRateMinor={p.hourlyRateMinor}
          isAdmin={ctx.role === 'owner' || ctx.role === 'admin'}
        />
      ) : (
        <DeliverablesView
          currentUserId={ctx.user.id}
          deliverables={p.deliverables}
          tasks={p.tasks.map((t) => ({ value: t.id, label: t.title }))}
          members={memberOptions}
          create={createDeliverableAction.bind(null, slug, p.id)}
          submit={submitForQcAction.bind(null, slug)}
          review={reviewDeliverableAction.bind(null, slug)}
          share={shareDeliverableAction.bind(null, slug)}
          timeZone={ctx.workspace.timezone}
        />
      )}
    </div>
  );
}
