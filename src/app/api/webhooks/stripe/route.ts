import { log } from '@/lib/log';
import { NextResponse } from 'next/server';
import { verifyStripeSignature } from '@/lib/adapters/payments/stripe';
import { serverEnv } from '@/lib/env';
// Service role: the webhook has no user session. It only inserts a payment after the
// signature is verified, and re-checks in code that the invoice belongs to the workspace
// named in the session metadata. Idempotent on the Stripe event id (payments.external_id).
import { createAdminClient } from '@/lib/supabase/admin';

interface CheckoutSession {
  id: string;
  mode?: string;
  customer?: string | null;
  subscription?: string | null;
  amount_total: number | null;
  currency: string | null;
  payment_status: string;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
}

export async function POST(request: Request) {
  const env = serverEnv();
  if (env.PAYMENTS_PROVIDER !== 'stripe' || !env.STRIPE_WEBHOOK_SECRET) {
    return new NextResponse('Not found', { status: 404 });
  }
  const payload = await request.text();
  if (
    !verifyStripeSignature(
      payload,
      request.headers.get('stripe-signature'),
      env.STRIPE_WEBHOOK_SECRET,
    )
  ) {
    return new NextResponse('Invalid signature', { status: 400 });
  }
  let event: { id: string; type: string; data: { object: CheckoutSession } };
  try {
    event = JSON.parse(payload) as typeof event;
  } catch {
    return new NextResponse('Invalid payload', { status: 400 });
  }
  if (event.type.startsWith('customer.subscription.')) {
    return applySubscriptionEvent(event.type, event.data.object as unknown as StripeSubscription);
  }
  if (event.type === 'checkout.session.completed' && event.data.object.mode === 'subscription') {
    return applyBillingCheckout(event.data.object);
  }
  // Other event types are acknowledged so Stripe stops retrying them.
  if (
    event.type !== 'checkout.session.completed' &&
    event.type !== 'checkout.session.async_payment_succeeded'
  ) {
    return NextResponse.json({ received: true });
  }
  const session = event.data.object;
  if (session.payment_status !== 'paid' || !session.amount_total || !session.currency) {
    return NextResponse.json({ received: true });
  }
  const invoiceId = session.metadata?.invoice_id ?? session.client_reference_id;
  const workspaceId = session.metadata?.workspace_id;
  if (!invoiceId || !workspaceId) return NextResponse.json({ received: true });

  const admin = createAdminClient();
  const { data: invoice } = await admin
    .from('invoices')
    .select('id, workspace_id, client_id, currency')
    .eq('id', invoiceId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (!invoice) return NextResponse.json({ received: true });

  const { error } = await admin.from('payments').insert({
    workspace_id: invoice.workspace_id,
    client_id: invoice.client_id,
    invoice_id: invoice.id,
    amount_minor: session.amount_total,
    currency: session.currency.toUpperCase(),
    method: 'stripe',
    reference: session.id,
    external_id: event.id,
  });
  // 23505: this event was already recorded (Stripe retries) — success, not an error.
  if (error && error.code !== '23505') {
    log.error('stripe.payment_not_recorded', { event: event.id, code: error.code });
    return new NextResponse('Could not record payment', { status: 500 });
  }
  return NextResponse.json({ received: true });
}

interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  current_period_end?: number;
  items?: { data: { price: { id: string }; current_period_end?: number }[] };
  metadata: Record<string, string> | null;
}

const STATUS_MAP: Record<string, 'trialing' | 'active' | 'past_due' | 'canceled'> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'past_due',
  incomplete: 'past_due',
  canceled: 'canceled',
  incomplete_expired: 'canceled',
  paused: 'canceled',
};

function planForPrice(priceId: string | undefined): string | null {
  const env = serverEnv();
  if (priceId && priceId === env.STRIPE_PRICE_PRO) return 'pro';
  if (priceId && priceId === env.STRIPE_PRICE_AGENCY) return 'agency';
  return null;
}

/** Workspace from the subscription metadata, checked against the stored subscription id. */
async function workspaceFor(admin: ReturnType<typeof createAdminClient>, sub: StripeSubscription) {
  const { data: byId } = await admin
    .from('subscriptions')
    .select('workspace_id')
    .eq('external_subscription_id', sub.id)
    .maybeSingle();
  if (byId) return byId.workspace_id;
  const ws = sub.metadata?.workspace_id;
  if (!ws) return null;
  // First event for this subscription: only accept a workspace whose stored customer matches
  // (set by checkout.session.completed) or that has no Stripe customer yet.
  const { data } = await admin
    .from('subscriptions')
    .select('workspace_id, external_customer_id')
    .eq('workspace_id', ws)
    .maybeSingle();
  if (!data) return null;
  if (data.external_customer_id && data.external_customer_id !== sub.customer) return null;
  return data.workspace_id;
}

async function applySubscriptionEvent(type: string, sub: StripeSubscription) {
  const admin = createAdminClient();
  const ws = await workspaceFor(admin, sub);
  if (!ws) return NextResponse.json({ received: true });
  const item = sub.items?.data[0];
  const ended = type === 'customer.subscription.deleted';
  const status = ended ? 'canceled' : (STATUS_MAP[sub.status] ?? 'past_due');
  // Canceled or unknown prices fall back to Free; a downgrade never deletes data.
  const plan =
    ended || status === 'canceled'
      ? 'free'
      : (planForPrice(item?.price.id) ?? sub.metadata?.plan ?? 'free');
  const periodEnd = item?.current_period_end ?? sub.current_period_end;
  const { error } = await admin.rpc('job_apply_subscription', {
    p_ws: ws,
    p_plan: plan,
    p_status: status === 'canceled' ? 'active' : status,
    p_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : undefined,
    p_customer: sub.customer,
    p_subscription: sub.id,
  });
  if (error) {
    log.error('stripe.subscription_not_applied', { subscription: sub.id, code: error.code });
    return new NextResponse('Could not apply subscription', { status: 500 });
  }
  return NextResponse.json({ received: true });
}

async function applyBillingCheckout(session: CheckoutSession) {
  const ws = session.metadata?.workspace_id;
  const plan = session.metadata?.plan;
  if (session.metadata?.kind !== 'billing' || !ws || !plan || !['pro', 'agency'].includes(plan)) {
    return NextResponse.json({ received: true });
  }
  const admin = createAdminClient();
  const { data: current } = await admin
    .from('subscriptions')
    .select('workspace_id, external_customer_id')
    .eq('workspace_id', ws)
    .maybeSingle();
  if (!current) return NextResponse.json({ received: true });
  const { error } = await admin.rpc('job_apply_subscription', {
    p_ws: ws,
    p_plan: plan,
    p_status: 'active',
    p_customer: session.customer ?? current.external_customer_id ?? undefined,
    p_subscription: session.subscription ?? undefined,
  });
  if (error) return new NextResponse('Could not apply subscription', { status: 500 });
  return NextResponse.json({ received: true });
}
