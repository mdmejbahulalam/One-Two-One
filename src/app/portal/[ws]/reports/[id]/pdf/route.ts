import { requirePortal } from '@/features/portal/session';
import { getReport } from '@/features/reports/queries';
import { reportPdfResponse } from '@/features/reports/pdf';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/portal/[ws]/reports/[id]/pdf'>,
) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  // RLS: portal users read only their client's sent reports.
  const report = await getReport(ctx.workspace.id, id, ctx.client.id);
  return reportPdfResponse(report, ctx.workspace.name, ctx.workspace.brandColor);
}
