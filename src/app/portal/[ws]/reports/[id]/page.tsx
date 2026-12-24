import type { Metadata } from 'next';
import Link from 'next/link';
import { ReportView } from '@/components/reports/report-view';
import { requirePortal } from '@/features/portal/session';
import { getReport } from '@/features/reports/queries';
import { formatPeriod } from '@/lib/reports';

export const metadata: Metadata = { title: 'Report' };

export default async function PortalReportPage({ params }: PageProps<'/portal/[ws]/reports/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  const report = await getReport(ctx.workspace.id, id, ctx.client.id);
  const base = `/portal/${ctx.workspace.slug}/reports`;
  return (
    <article aria-labelledby="report-heading" className="flex flex-col gap-4">
      <Link href={base} className="text-sm">
        ← Reports
      </Link>
      <header className="flex flex-col gap-1">
        <h1 id="report-heading" className="text-xl font-semibold">
          {report.title}
        </h1>
        <p className="text-base text-fg-secondary">
          {formatPeriod(report.periodStart, report.periodEnd)} ·{' '}
          <a href={`${base}/${report.id}/pdf`}>Download PDF</a>
        </p>
      </header>
      <ReportView summary={report.summary} data={report.data} />
    </article>
  );
}
