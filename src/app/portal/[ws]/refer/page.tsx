import type { Metadata } from 'next';
import { ReferralForm } from '@/components/growth/growth-controls';
import { StatusBadge } from '@/components/ui/badge';
import { requirePortal } from '@/features/portal/session';
import { REFERRAL_STATUS_LABELS } from '@/lib/growth';
import { createClient } from '@/lib/supabase/server';
import { submitReferralAction } from '../growth-actions';

export const metadata: Metadata = { title: 'Refer a business' };

export default async function PortalReferPage({ params }: PageProps<'/portal/[ws]/refer'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  // RLS returns only this client's referrals.
  const { data } = await supabase
    .from('referrals')
    .select('id, referred_name, referred_company, status')
    .eq('client_id', ctx.client.id)
    .order('created_at', { ascending: false })
    .limit(50);
  const referrals = data ?? [];
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">Refer a business</h1>
        <p className="text-base text-fg-secondary">
          Know someone who could use {ctx.workspace.name}? Tell us and we will get in touch.
        </p>
      </header>
      <ReferralForm submit={submitReferralAction.bind(null, ctx.workspace.slug)} />
      {referrals.length ? (
        <section aria-labelledby="your-referrals" className="flex flex-col gap-2">
          <h2 id="your-referrals" className="text-lg font-semibold">
            Your referrals
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="font-medium">
                  {r.referred_company
                    ? `${r.referred_name}, ${r.referred_company}`
                    : r.referred_name}
                </span>
                <StatusBadge status={r.status} label={REFERRAL_STATUS_LABELS[r.status]} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
