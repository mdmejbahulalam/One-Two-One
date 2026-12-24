import { getReport } from '@/features/reports/queries';
import { reportPdfResponse } from '@/features/reports/pdf';
import { requireWorkspace } from '@/lib/auth/session';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/app/[ws]/clients/[id]/reports/[reportId]/pdf'>,
) {
  const { ws, id, reportId } = await params;
  const ctx = await requireWorkspace(ws);
  // RLS: team members with access to the client.
  const report = await getReport(ctx.workspace.id, reportId, id);
  return reportPdfResponse(report, ctx.workspace.name, ctx.workspace.brand_color);
}
