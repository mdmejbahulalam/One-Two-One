import type { Metadata } from 'next';
import Link from 'next/link';
import { ReportEditor } from '@/components/reports/report-controls';
import { ReportView } from '@/components/reports/report-view';
import { StatusBadge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { getReport } from '@/features/reports/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { formatPeriod, REPORT_STATUS_LABELS } from '@/lib/reports';
import {
  deleteReportAction,
  refreshReportAction,
  saveReportTextAction,
  sendReportAction,
} from '../actions';

export const metadata: Metadata = { title: 'Report' };

export default async function ClientReportPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/reports/[reportId]'>) {
  const { ws, id, reportId } = await params;
  const ctx = await requireWorkspace(ws);
  const report = await getReport(ctx.workspace.id, reportId, id);
  const slug = ctx.workspace.slug;
  const base = `/app/${slug}/clients/${report.clientId}/reports`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const draft = report.status === 'draft';
  return (
    <article aria-labelledby="report-heading" className="flex flex-col gap-4">
      <Link href={base} className="text-sm">
        ← Reports
      </Link>
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="report-heading" className="text-lg font-semibold">
            {report.title}
          </h2>
          <StatusBadge status={report.status} label={REPORT_STATUS_LABELS[report.status]} />
        </div>
        <p className="text-base text-fg-secondary">
          {formatPeriod(report.periodStart, report.periodEnd)} ·{' '}
          {report.sentAt ? (
            <>
              sent <RelativeTime value={report.sentAt} timeZone={ctx.workspace.timezone} />
            </>
          ) : (
            <>
              data from{' '}
              <RelativeTime value={report.generatedAt} timeZone={ctx.workspace.timezone} />
            </>
          )}{' '}
          · <a href={`${base}/${report.id}/pdf`}>Download PDF</a>
        </p>
      </header>
      {admin && draft ? (
        <ReportEditor
          title={report.title}
          summary={report.summary}
          clientName={report.clientName}
          backHref={base}
          saveText={saveReportTextAction.bind(null, slug, report.id)}
          refresh={refreshReportAction.bind(null, slug, report.id)}
          send={sendReportAction.bind(null, slug, report.id)}
          remove={deleteReportAction.bind(null, slug, report.id)}
        />
      ) : null}
      {draft ? (
        <p className="text-sm text-fg-secondary">Preview: this is what the client will see.</p>
      ) : null}
      <ReportView summary={report.summary} data={report.data} />
    </article>
  );
}
