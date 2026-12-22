import Papa from 'papaparse';
import { listClients } from '@/features/clients/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { csvSafe } from '@/lib/csv/import';
import { fromMinorUnits } from '@/lib/money';
import { clientFiltersSchema } from '@/lib/validation/clients';

/**
 * CSV export of the clients list with the same filters as the page. Read-only GET. Rows
 * come from the caller's RLS client, so members export only clients they can see.
 * Cells are neutralised against spreadsheet formula injection.
 */
export async function GET(request: Request, { params }: RouteContext<'/app/[ws]/clients/export'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const sp = new URL(request.url).searchParams;
  const filters = clientFiltersSchema.parse(Object.fromEntries(sp.entries()));
  const rows = await listClients(ctx.workspace.id, filters, 10000);
  const csv = Papa.unparse({
    fields: [
      'Name',
      'Status',
      'Website',
      'Industry',
      'Decision maker',
      'Monthly value',
      'Currency',
      'Renewal date',
      'Assignees',
      'Tags',
    ],
    data: rows.map((r) =>
      [
        r.name,
        r.status,
        r.website,
        r.industry,
        r.decisionMaker,
        fromMinorUnits(r.monthlyValueMinor, r.currency),
        r.currency,
        r.renewalDate,
        r.assignees.map((a) => a.name).join('; '),
        r.tags.map((t) => t.name).join('; '),
      ].map(csvSafe),
    ),
  });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(`\uFEFF${csv}`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="clients-${ctx.workspace.slug}-${date}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
}
