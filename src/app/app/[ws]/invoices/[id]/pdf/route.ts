import { notFound } from 'next/navigation';
import { invoicePdfResponse } from '@/features/invoices/pdf-response';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/app/[ws]/invoices/[id]/pdf'>,
) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  return invoicePdfResponse({
    workspaceId: ctx.workspace.id,
    invoiceId: id,
    agency: ctx.workspace.name,
    brandColor: ctx.workspace.brand_color,
  });
}
