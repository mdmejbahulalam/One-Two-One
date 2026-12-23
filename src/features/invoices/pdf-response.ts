import 'server-only';
import { getInvoice } from './queries';
import { renderInvoicePdf } from './pdf';

/**
 * Renders an invoice as it is now (payments included) with the caller's RLS client, so the
 * same code serves owners/admins and the client's portal users. Read-only GET.
 */
export async function invoicePdfResponse(input: {
  workspaceId: string;
  invoiceId: string;
  agency: string;
  brandColor: string | null;
}): Promise<Response> {
  const invoice = await getInvoice(input.workspaceId, input.invoiceId);
  const bytes = await renderInvoicePdf(invoice, input.agency, input.brandColor);
  return new Response(Buffer.from(bytes), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="${invoice.number}.pdf"`,
      'cache-control': 'private, no-store',
    },
  });
}
