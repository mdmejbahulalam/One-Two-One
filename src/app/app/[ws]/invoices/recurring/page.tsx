import { Repeat } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { EmptyState } from '@/components/ui/states';
import { listSchedules } from '@/features/invoices/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate, todayInTimeZone } from '@/lib/dates';
import { upcomingRuns } from '@/lib/invoices/rules';
import { createClient } from '@/lib/supabase/server';
import { INTERVAL_LABELS } from '@/lib/validation/sales';
import { createScheduleAction, deleteScheduleAction, setScheduleActiveAction } from '../actions';
import { NewScheduleDialog, ScheduleControls } from './schedule-forms';

export const metadata: Metadata = { title: 'Recurring invoices' };

export default async function RecurringPage({ params }: PageProps<'/app/[ws]/invoices/recurring'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [schedules, { data: clients }] = await Promise.all([
    listSchedules(ctx.workspace.id),
    supabase
      .from('clients')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .order('name'),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Recurring invoices</h1>
          <p className="text-base text-fg-secondary">
            Each schedule creates an invoice on its billing day (in {ctx.workspace.timezone}), as a
            draft for review or sent straight away.
          </p>
        </div>
        <NewScheduleDialog
          currency={ctx.workspace.currency}
          today={todayInTimeZone(ctx.workspace.timezone)}
          clients={(clients ?? []).map((c) => ({ value: c.id, label: c.name }))}
          create={createScheduleAction.bind(null, slug)}
        />
      </header>
      {schedules.length ? (
        <ul className="flex flex-col gap-3" aria-label="Schedules">
          {schedules.map((s) => {
            const total = s.items.reduce(
              (sum, i) => sum + Math.round(i.quantity * i.unit_price_minor),
              0,
            );
            const next = s.active ? upcomingRuns(s.nextRunDate, s.interval, 3, s.endDate) : [];
            return (
              <li
                key={s.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border-subtle bg-raised p-4"
              >
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    {s.clientName} {s.active ? null : <Badge tone="neutral">Paused</Badge>}
                  </p>
                  <p className="text-base">
                    {s.items.map((i) => i.description).join(', ')} ·{' '}
                    <Money amountMinor={total} currency={s.currency} />{' '}
                    {INTERVAL_LABELS[s.interval]}
                  </p>
                  <p className="text-sm text-fg-secondary">
                    {s.autoSend ? 'Sent automatically' : 'Created as a draft'} · due {s.netDays}{' '}
                    days after issue
                    {s.endDate ? ` · ends ${formatDueDate(s.endDate)}` : ''}
                  </p>
                  {next.length ? (
                    <p className="text-sm text-fg-secondary">
                      Next: {next.map((d) => formatDueDate(d)).join(', ')}
                    </p>
                  ) : null}
                </div>
                <ScheduleControls
                  label={s.clientName}
                  active={s.active}
                  setActive={setScheduleActiveAction.bind(null, slug, s.id)}
                  remove={deleteScheduleAction.bind(null, slug, s.id)}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={Repeat}
          title="No recurring invoices"
          description="Bill retainers automatically every month, quarter or year."
        />
      )}
    </>
  );
}
