import { FileBarChart } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/ui/states';
import { requirePortal } from '@/features/portal/session';
import { listClientReports } from '@/features/reports/queries';
import { formatPeriod } from '@/lib/reports';

export const metadata: Metadata = { title: 'Reports' };

export default async function PortalReportsPage({ params }: PageProps<'/portal/[ws]/reports'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  // RLS returns only this client's sent reports.
  const reports = await listClientReports(ctx.client.id);
  const base = `/portal/${ctx.workspace.slug}/reports`;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">Reports</h1>
        <p className="text-base text-fg-secondary">
          What {ctx.workspace.name} did for you, period by period.
        </p>
      </header>
      {reports.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {reports.map((r) => (
            <li key={r.id} className="flex flex-col p-3">
              <Link href={`${base}/${r.id}`} className="font-medium">
                {r.title}
              </Link>
              <span className="text-sm text-fg-secondary">
                {formatPeriod(r.periodStart, r.periodEnd)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={FileBarChart}
          title="No reports yet"
          description="Reports appear here once the team sends them to you."
        />
      )}
    </div>
  );
}
