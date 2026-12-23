'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createPortalSession, createSubscriptionCheckout } from '@/lib/adapters/payments/stripe';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { runAction } from '@/lib/actions';
import { requireRecentMfa, requireRole, requireWorkspace } from '@/lib/auth/session';
import { serverEnv } from '@/lib/env';
import { AppError, type ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

async function ownerContext(slug: string) {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, ['owner']);
  requireRecentMfa(ctx);
  await enforceRateLimit('checkout', [ctx.user.id]);
  const env = serverEnv();
  if (env.PAYMENTS_PROVIDER !== 'stripe' || !env.STRIPE_SECRET_KEY) {
    throw new AppError(
      'FORBIDDEN',
      'Online billing is not set up. Contact us to change your plan.',
    );
  }
  const supabase = await createClient();
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('external_customer_id, external_subscription_id, plan_id')
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  return { ctx, env, secretKey: env.STRIPE_SECRET_KEY, sub };
}

/** Owner upgrades to a paid plan through Stripe Checkout; the webhook applies the plan. */
export async function choosePlanAction(slug: string, plan: string): Promise<ActionResult<null>> {
  const target: { url: string | null } = { url: null };
  const result = await runAction(async () => {
    const chosen = z.enum(['pro', 'agency']).parse(plan);
    const { ctx, env, secretKey, sub } = await ownerContext(slug);
    const priceId = chosen === 'pro' ? env.STRIPE_PRICE_PRO : env.STRIPE_PRICE_AGENCY;
    if (!priceId) throw new AppError('FORBIDDEN', 'This plan is not available online. Contact us.');
    const back = `${env.NEXT_PUBLIC_APP_URL}/app/${ctx.workspace.slug}/settings/billing`;
    // An existing subscription changes plan in the Customer Portal (prorations, cancel).
    if (sub?.external_subscription_id && sub.external_customer_id) {
      target.url = await createPortalSession({
        secretKey,
        customerId: sub.external_customer_id,
        returnUrl: back,
      });
    } else {
      target.url = await createSubscriptionCheckout({
        secretKey,
        workspaceId: ctx.workspace.id,
        plan: chosen,
        priceId,
        customerId: sub?.external_customer_id,
        customerEmail: ctx.user.email,
        successUrl: `${back}?checkout=done`,
        cancelUrl: back,
      });
    }
    return null;
  });
  if (result.ok && target.url) redirect(target.url);
  return result;
}

/** Stripe Customer Portal: payment method, invoices, plan change and cancellation. */
export async function openBillingPortalAction(slug: string): Promise<ActionResult<null>> {
  const target: { url: string | null } = { url: null };
  const result = await runAction(async () => {
    const { ctx, env, secretKey, sub } = await ownerContext(slug);
    if (!sub?.external_customer_id)
      throw new AppError('NOT_FOUND', 'There is no billing account yet.');
    target.url = await createPortalSession({
      secretKey,
      customerId: sub.external_customer_id,
      returnUrl: `${env.NEXT_PUBLIC_APP_URL}/app/${ctx.workspace.slug}/settings/billing`,
    });
    return null;
  });
  if (result.ok && target.url) redirect(target.url);
  return result;
}
