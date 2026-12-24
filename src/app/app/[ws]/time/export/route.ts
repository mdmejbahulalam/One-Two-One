import { listWeekEntries } from '@/features/time/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { hoursDecimal } from '@/lib/time/duration';
import { toCsv } from '@/lib/zip';
import { timesheetScope } from '../week';

const HEADERS = ['date', 'client', 'project', 'task', 'note', 'minutes', 'hours', 'billable'];

/** The timesheet week as CSV (read-only GET; same scope rules as the page). */
export async function GET(request: Request, { params }: RouteContext<'/app/[ws]/time/export'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { start, end, userId } = timesheetScope(ctx, sp);
  const entries = await listWeekEntries(ctx.workspace.id, userId, start, end);
  const rows = entries.map((e) => ({
    date: e.entryDate,
    client: e.clientName,
    project: e.projectName,
    task: e.taskTitle ?? '',
    note: e.note ?? '',
    minutes: String(e.minutes ?? 0),
    hours: hoursDecimal(e.minutes ?? 0),
    billable: e.billable ? 'yes' : 'no',
  }));
  const body = rows.length ? toCsv(rows) : HEADERS.join(',');
  return new Response(`${body}\r\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="timesheet-${start}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
}
