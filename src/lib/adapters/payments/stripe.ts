import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Minimal Stripe client over fetch (no SDK dependency): Checkout Sessions for invoice
 * payments and webhook signature checks. Amounts are ISO minor units, as Stripe expects.
 */

const API = 'https://api.stripe.com/v1';

function form(data: Record<string, string>): string {
  return new URLSearchParams(data).toString();
}

async function stripePost<T>(
  secretKey: string,
  path: string,
  body: Record<string, string>,
  idempotencyKey?: string,
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${secretKey}`,
      'content-type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
    },
    body: form(body),
  });
  if (!res.ok) throw new Error(`Stripe ${path} failed with ${String(res.status)}`);
  return (await res.json()) as T;
}

/** Checkout for a SaaS plan subscription; the webhook applies the plan when it completes. */
export async function createSubscriptionCheckout(input: {
  secretKey: string;
  workspaceId: string;
  plan: string;
  priceId: string;
  customerId?: string | null;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const body: Record<string, string> = {
    mode: 'subscription',
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.workspaceId,
    'line_items[0][price]': input.priceId,
    'line_items[0][quantity]': '1',
    'metadata[kind]': 'billing',
    'metadata[workspace_id]': input.workspaceId,
    'metadata[plan]': input.plan,
    'subscription_data[metadata][workspace_id]': input.workspaceId,
    'subscription_data[metadata][plan]': input.plan,
  };
  if (input.customerId) body.customer = input.customerId;
  else if (input.customerEmail) body.customer_email = input.customerEmail;
  const session = await stripePost<{ url?: string }>(input.secretKey, '/checkout/sessions', body);
  if (!session.url) throw new Error('Stripe returned no checkout URL');
  return session.url;
}

/** Stripe Customer Portal (change plan, payment method, cancel, invoices). */
export async function createPortalSession(input: {
  secretKey: string;
  customerId: string;
  returnUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url?: string }>(input.secretKey, '/billing_portal/sessions', {
    customer: input.customerId,
    return_url: input.returnUrl,
  });
  if (!session.url) throw new Error('Stripe returned no portal URL');
  return session.url;
}

export interface CheckoutInput {
  secretKey: string;
  invoiceId: string;
  workspaceId: string;
  number: string;
  amountMinor: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string | null;
}

/** Creates a Checkout Session and returns its hosted URL. */
export async function createCheckoutSession(input: CheckoutInput): Promise<string> {
  const body: Record<string, string> = {
    mode: 'payment',
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.invoiceId,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': input.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(input.amountMinor),
    'line_items[0][price_data][product_data][name]': `Invoice ${input.number}`,
    'metadata[invoice_id]': input.invoiceId,
    'metadata[workspace_id]': input.workspaceId,
  };
  if (input.customerEmail) body.customer_email = input.customerEmail;
  const res = await fetch(`${API}/checkout/sessions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${input.secretKey}`,
      'content-type': 'application/x-www-form-urlencoded',
      // The same invoice and amount reuse one session for a minute (double clicks).
      'idempotency-key': `checkout:${input.invoiceId}:${String(input.amountMinor)}:${String(Math.floor(Date.now() / 60_000))}`,
    },
    body: form(body),
  });
  if (!res.ok) throw new Error(`Stripe checkout failed with ${String(res.status)}`);
  const session = (await res.json()) as { url?: string };
  if (!session.url) throw new Error('Stripe returned no checkout URL');
  return session.url;
}

/**
 * Verifies a `Stripe-Signature` header (v1 HMAC-SHA256 of "timestamp.payload") within a
 * tolerance window, comparing in constant time.
 */
export function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  now: number = Date.now(),
  toleranceSeconds = 300,
): boolean {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string | undefined]);
  const timestamp = parts.find(([k]) => k === 't')?.[1];
  const signatures = parts.filter(([k]) => k === 'v1').map(([, v]) => v ?? '');
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  const a = Buffer.from(expected, 'hex');
  return signatures.some((s) => {
    const b = Buffer.from(s, 'hex');
    return b.length === a.length && timingSafeEqual(a, b);
  });
}
