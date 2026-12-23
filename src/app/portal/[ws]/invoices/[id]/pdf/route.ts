import { invoicePdfResponse } from '@/features/invoices/pdf-response';
import { requirePortal } from '@/features/portal/session';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/portal/[ws]/invoices/[id]/pdf'>,
) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  return invoicePdfResponse({
    workspaceId: ctx.workspace.id,
    invoiceId: id,
    agency: ctx.workspace.name,
    brandColor: ctx.workspace.brandColor,
  });
}
