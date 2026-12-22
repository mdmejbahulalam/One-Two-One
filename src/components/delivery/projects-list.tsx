import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import type { ProjectRow } from '@/features/delivery/queries';
import { formatDueDate } from '@/lib/dates';
import { PROJECT_STATUS_LABELS } from '@/lib/validation/delivery';

export function ProjectsList({
  rows,
  slug,
  showClient = false,
}: {
  rows: ProjectRow[];
  slug: string;
  showClient?: boolean;
}) {
  return (
    <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
      {rows.map((p) => {
        const percent = p.tasksTotal ? Math.round((p.tasksDone / p.tasksTotal) * 100) : 0;
        return (
          <li key={p.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_10rem_12rem] sm:items-center">
            <div className="flex min-w-0 flex-col">
              <Link href={`/app/${slug}/projects/${p.id}`} className="font-medium">
                {p.name}
              </Link>
              <span className="text-sm text-fg-secondary">
                {showClient ? `${p.clientName} · ` : ''}
                {p.startDate ? formatDueDate(p.startDate) : 'No start date'}
                {p.endDate ? ` → ${formatDueDate(p.endDate)}` : ''}
              </span>
            </div>
            <StatusBadge status={p.status} label={PROJECT_STATUS_LABELS[p.status]} />
            <div className="flex items-center gap-2">
              <ProgressBar value={percent} label={`${p.name} progress`} />
              <span className="num text-sm text-fg-muted">
                {p.tasksDone}/{p.tasksTotal}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
