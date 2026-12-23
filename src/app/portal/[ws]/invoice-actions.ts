'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requirePortal } from '@/features/portal/session';
import { createCheckoutSession } from '@/lib/adapters/payments/stripe';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { runAction } from '@/lib/actions';
import { serverEnv } from '@/lib/env';
import { AppError, type ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

/**
 * Starts a Stripe Checkout for what is still due on an invoice and sends the client there.
 * The invoice is read with the portal user's RLS client, so only their own client's open
 * invoices can be paid; the webhook records the payment when Stripe confirms it.
 */
export async function payInvoiceAction(
  slug: string,
  invoiceId: string,
): Promise<ActionResult<null>> {
  const target: { url: string | null } = { url: null };
  const result = await runAction(async () => {
    const env = serverEnv();
    if (env.PAYMENTS_PROVIDER !== 'stripe' || !env.STRIPE_SECRET_KEY) {
      throw new AppError(
        'FORBIDDEN',
        'Online payment is not available. Please pay by bank transfer.',
      );
    }
    const ctx = await requirePortal(slug);
    await enforceRateLimit('checkout', [ctx.user.id]);
    const supabase = await createClient();
    const { data: invoice } = await supabase
      .from('invoices')
      .select('id, number, status, total_minor, amount_paid_minor, currency')
      .eq('id', z.uuid().parse(invoiceId))
      .eq('client_id', ctx.client.id)
      .maybeSingle();
    if (!invoice) throw new AppError('NOT_FOUND', 'We could not find that invoice.');
    const due = invoice.total_minor - invoice.amount_paid_minor;
    if (!['sent', 'partial', 'overdue'].includes(invoice.status) || due <= 0) {
      throw new AppError('CONFLICT', 'This invoice has nothing left to pay.');
    }
    const back = `${env.NEXT_PUBLIC_APP_URL}/portal/${ctx.workspace.slug}/invoices/${invoice.id}`;
    target.url = await createCheckoutSession({
      secretKey: env.STRIPE_SECRET_KEY,
      invoiceId: invoice.id,
      workspaceId: ctx.workspace.id,
      number: invoice.number,
      amountMinor: due,
      currency: invoice.currency,
      successUrl: `${back}?paid=1`,
      cancelUrl: back,
      customerEmail: ctx.user.email,
    });
    return null;
  });
  if (result.ok && target.url) redirect(target.url);
  return result;
}
