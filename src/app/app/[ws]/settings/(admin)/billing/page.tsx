import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { isPlanId, PLAN_IDS, PLANS } from '@/config/plans';
import { formatBytes } from '@/lib/files/format';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDueDate } from '@/lib/dates';
import { serverEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { choosePlanAction, openBillingPortalAction } from './actions';
import { ActionButton } from './plan-buttons';

export const metadata: Metadata = { title: 'Billing' };

function Meter({
  label,
  used,
  limit,
  format,
}: {
  label: string;
  used: number;
  limit: number | null;
  format?: (n: number) => string;
}) {
  const f = format ?? ((n: number) => n.toLocaleString('en-US'));
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const over = limit !== null && used >= limit;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-base">
        <span>{label}</span>
        <span className={cn('num', over && 'text-danger')}>
          {f(used)} / {limit === null ? 'Unlimited' : f(limit)}
        </span>
      </div>
      {limit !== null ? (
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          className="h-2 overflow-hidden rounded-full bg-hover"
        >
          <div
            className={cn('h-full', over ? 'bg-danger-solid' : 'bg-accent')}
            style={{ width: `${String(pct)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Owner only (spec §6): plan, usage against limits, and plan changes. */
export default async function BillingPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/settings/billing'>) {
  const { ws } = await params;
  const { checkout } = await searchParams;
  const ctx = await requireWorkspace(ws);
  if (ctx.role !== 'owner') notFound();
  const supabase = await createClient();
  const [{ data: sub }, { data: usage }] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('plan_id, status, current_period_end, external_customer_id')
      .eq('workspace_id', ctx.workspace.id)
      .maybeSingle(),
    supabase
      .from('usage_counters')
      .select('clients, seats, storage_bytes')
      .eq('workspace_id', ctx.workspace.id)
      .maybeSingle(),
  ]);
  const planId =
    sub && isPlanId(sub.plan_id) && (sub.status === 'active' || sub.status === 'trialing')
      ? sub.plan_id
      : 'free';
  const plan = PLANS[planId];
  const env = serverEnv();
  const online = env.PAYMENTS_PROVIDER === 'stripe' && !!env.STRIPE_SECRET_KEY;
  const priceFor = {
    free: null,
    pro: env.STRIPE_PRICE_PRO,
    agency: env.STRIPE_PRICE_AGENCY,
  } as const;
  const slug = ctx.workspace.slug;
  return (
    <section aria-labelledby="billing-heading" className="flex max-w-4xl flex-col gap-6">
      <div>
        <h2 id="billing-heading" className="text-lg font-semibold">
          Billing
        </h2>
        <p className="text-base text-fg-secondary">
          Your plan and what you use. Changing plan never deletes data: over a limit, you just
          cannot add more until you upgrade or remove items.
        </p>
      </div>
      {checkout === 'done' ? (
        <p role="status" className="rounded-md border border-border-subtle bg-raised p-3 text-base">
          Thank you. Your plan updates as soon as Stripe confirms the payment.
        </p>
      ) : null}
      <div className="glass flex flex-col gap-4 p-4" data-testid="current-plan">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-md font-semibold">{plan.name} plan</p>
          {sub && sub.status !== 'active' ? (
            <Badge tone="warning">{sub.status.replace('_', ' ')}</Badge>
          ) : null}
          {sub?.current_period_end ? (
            <span className="text-sm text-fg-secondary">
              Renews {formatDueDate(sub.current_period_end.slice(0, 10))}
            </span>
          ) : null}
          {online && sub?.external_customer_id ? (
            <span className="ml-auto">
              <ActionButton label="Manage billing" run={openBillingPortalAction.bind(null, slug)} />
            </span>
          ) : null}
        </div>
        <Meter label="Clients" used={usage?.clients ?? 0} limit={plan.limits.clients} />
        <Meter label="Team seats" used={usage?.seats ?? 0} limit={plan.limits.seats} />
        <Meter
          label="File storage"
          used={usage?.storage_bytes ?? 0}
          limit={plan.limits.storageMb * 1024 * 1024}
          format={formatBytes}
        />
      </div>
      <ul className="grid gap-4 md:grid-cols-3" aria-label="Plans">
        {PLAN_IDS.map((id) => {
          const p = PLANS[id];
          const current = id === planId;
          return (
            <li
              key={id}
              className={cn('glass flex flex-col gap-3 p-4', current && 'border-accent')}
            >
              <p className="text-md font-semibold">
                {p.name} {current ? <Badge tone="info">Current</Badge> : null}
              </p>
              <ul className="flex flex-col gap-1 text-base text-fg-secondary">
                <li>
                  {p.limits.clients === null
                    ? 'Unlimited clients'
                    : `${String(p.limits.clients)} clients`}
                </li>
                <li>{`${String(p.limits.seats)} team ${p.limits.seats === 1 ? 'seat' : 'seats'}`}</li>
                <li>{formatBytes(p.limits.storageMb * 1024 * 1024)} storage</li>
                <li>{p.limits.recurringInvoices ? 'Recurring invoices' : 'One-off invoices'}</li>
              </ul>
              <div className="mt-auto">
                {current || id === 'free' ? null : online && priceFor[id] ? (
                  <ActionButton
                    label={`Switch to ${p.name}`}
                    variant="primary"
                    run={choosePlanAction.bind(null, slug, id)}
                  />
                ) : (
                  <p className="text-base">
                    {env.SUPPORT_EMAIL ? (
                      <a
                        href={`mailto:${env.SUPPORT_EMAIL}?subject=${encodeURIComponent(`${p.name} plan for ${ctx.workspace.name}`)}`}
                      >
                        Contact us
                      </a>
                    ) : (
                      'Contact us'
                    )}{' '}
                    to switch to {p.name}.
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {online ? (
        <p className="text-sm text-fg-muted">
          To move down to Free, cancel in Manage billing; nothing is deleted.
        </p>
      ) : null}
    </section>
  );
}
