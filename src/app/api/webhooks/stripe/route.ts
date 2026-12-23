import { NextResponse } from 'next/server';
import { verifyStripeSignature } from '@/lib/adapters/payments/stripe';
import { serverEnv } from '@/lib/env';
// Service role: the webhook has no user session. It only inserts a payment after the
// signature is verified, and re-checks in code that the invoice belongs to the workspace
// named in the session metadata. Idempotent on the Stripe event id (payments.external_id).
import { createAdminClient } from '@/lib/supabase/admin';

interface CheckoutSession {
  id: string;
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
    console.error(`[stripe] could not record payment for ${event.id}: ${error.code}`);
    return new NextResponse('Could not record payment', { status: 500 });
  }
  return NextResponse.json({ received: true });
}
