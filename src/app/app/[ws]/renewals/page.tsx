import { CalendarClock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RenewalForm } from '@/components/growth/growth-controls';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { EmptyState } from '@/components/ui/states';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { addDaysToDate, formatDueDate, todayInTimeZone } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import { recordRenewalAction } from './actions';

export const metadata: Metadata = { title: 'Renewals' };

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function dueText(days: number): string {
  if (days < 0) return `${String(-days)} ${days === -1 ? 'day' : 'days'} overdue`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${String(days)} days`;
}

/** Clients renewing in the next 90 days (or overdue), and recent renewal decisions. */
export default async function RenewalsPage({ params }: PageProps<'/app/[ws]/renewals'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const base = `/app/${ctx.workspace.slug}`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const today = todayInTimeZone(ctx.workspace.timezone);
  const supabase = await createClient();
  const [{ data: clients }, { data: history }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, renewal_date, monthly_value_minor, currency')
      .is('deleted_at', null)
      .in('status', ['onboarding', 'active', 'paused'])
      .not('renewal_date', 'is', null)
      .lte('renewal_date', addDaysToDate(today, 90))
      .order('renewal_date'),
    supabase
      .from('client_renewals')
      .select(
        'id, outcome, previous_date, new_date, note, created_at, client_id, client:clients!inner(name)',
      )
      .order('created_at', { ascending: false })
      .limit(20),
  ]);
  const upcoming = (clients ?? []).flatMap((c) =>
    c.renewal_date
      ? [{ ...c, renewal_date: c.renewal_date, days: daysBetween(today, c.renewal_date) }]
      : [],
  );
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Renewals</h1>
        <p className="text-base text-fg-secondary">
          Clients renewing in the next 90 days. The team is reminded 30 and 7 days before.
        </p>
      </header>
      {upcoming.length ? (
        <ul
          aria-label="Upcoming renewals"
          className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle"
        >
          {upcoming.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 p-3" data-testid="renewal">
              <div className="flex min-w-0 flex-1 flex-col">
                <Link href={`${base}/clients/${c.id}`} className="font-medium">
                  {c.name}
                </Link>
                <span className="text-sm text-fg-secondary">
                  {formatDueDate(c.renewal_date)}
                  {admin ? (
                    <>
                      {' · '}
                      <Money amountMinor={c.monthly_value_minor} currency={c.currency} /> a month
                    </>
                  ) : null}
                </span>
              </div>
              <Badge tone={c.days < 0 ? 'danger' : c.days <= 7 ? 'warning' : 'neutral'}>
                {dueText(c.days)}
              </Badge>
              {admin ? (
                <RenewalForm
                  clientName={c.name}
                  currency={c.currency}
                  defaultDate={addDaysToDate(c.renewal_date, 365)}
                  record={recordRenewalAction.bind(null, ctx.workspace.slug, c.id)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={CalendarClock}
          title="No renewals coming up"
          description="Set a renewal date on a client to see it here 90 days ahead."
        />
      )}
      {history?.length ? (
        <section aria-labelledby="renewal-history" className="flex flex-col gap-2">
          <h2 id="renewal-history" className="text-lg font-semibold">
            Recent decisions
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {history.map((h) => (
              <li key={h.id} className="flex flex-col p-3">
                <span>
                  <Link href={`${base}/clients/${h.client_id}`} className="font-medium">
                    {h.client.name}
                  </Link>{' '}
                  {h.outcome === 'renewed' && h.new_date
                    ? `renewed until ${formatDueDate(h.new_date)}`
                    : 'did not renew'}
                </span>
                {h.note ? <span className="text-sm text-fg-secondary">{h.note}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
