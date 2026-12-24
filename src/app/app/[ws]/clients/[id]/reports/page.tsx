import { FileBarChart } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MonthlyReportsToggle, NewReportForm } from '@/components/reports/report-controls';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { listClientReports } from '@/features/reports/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { todayInTimeZone } from '@/lib/dates';
import { formatPeriod, previousMonth, REPORT_STATUS_LABELS } from '@/lib/reports';
import { createClient } from '@/lib/supabase/server';
import { generateReportAction, setMonthlyReportsAction } from './actions';

export const metadata: Metadata = { title: 'Reports' };

export default async function ClientReportsPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/reports'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const supabase = await createClient();
  const [reports, { data: settings }] = await Promise.all([
    listClientReports(client.id),
    supabase.from('clients').select('monthly_reports').eq('id', client.id).maybeSingle(),
  ]);
  const slug = ctx.workspace.slug;
  const base = `/app/${slug}/clients/${client.id}/reports`;
  return (
    <section aria-labelledby="reports-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="reports-heading" className="text-lg font-semibold">
          Reports
        </h2>
        <p className="text-base text-fg-secondary">
          A summary of each period for {client.name}: work done, approvals, time and billing.
        </p>
      </div>
      {admin ? (
        <div className="flex flex-col gap-4">
          <MonthlyReportsToggle
            initial={settings?.monthly_reports ?? false}
            save={setMonthlyReportsAction.bind(null, slug, client.id)}
          />
          <NewReportForm
            defaultMonth={previousMonth(todayInTimeZone(ctx.workspace.timezone))}
            generate={generateReportAction.bind(null, slug, client.id)}
            hrefFor={(rid) => `${base}/${rid}`}
          />
        </div>
      ) : null}
      {reports.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {reports.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex flex-col">
                <Link href={`${base}/${r.id}`} className="font-medium">
                  {r.title}
                </Link>
                <span className="text-sm text-fg-secondary">
                  {formatPeriod(r.periodStart, r.periodEnd)}
                </span>
              </div>
              <StatusBadge status={r.status} label={REPORT_STATUS_LABELS[r.status]} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={FileBarChart}
          title="No reports yet"
          description={
            admin
              ? 'Create one for last month, or switch on monthly drafts.'
              : 'Owners and admins create reports for this client.'
          }
        />
      )}
    </section>
  );
}
