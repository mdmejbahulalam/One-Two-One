import { Handshake } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReferralControls } from '@/components/growth/growth-controls';
import { RelativeTime } from '@/components/ui/relative-time';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { REFERRAL_STATUS_LABELS } from '@/lib/growth';
import { createClient } from '@/lib/supabase/server';
import { convertReferralAction, setReferralStatusAction } from './actions';

export const metadata: Metadata = { title: 'Referrals' };

/** Businesses clients referred from the portal. */
export default async function ReferralsPage({ params }: PageProps<'/app/[ws]/referrals'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const slug = ctx.workspace.slug;
  const base = `/app/${slug}`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const supabase = await createClient();
  const { data } = await supabase
    .from('referrals')
    .select(
      'id, referred_name, referred_email, referred_company, note, status, lead_client_id, created_at, client_id, client:clients!referrals_client_id_fkey(name)',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  const referrals = data ?? [];
  const won = referrals.filter((r) => r.status === 'won').length;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Referrals</h1>
        <p className="text-base text-fg-secondary">
          {referrals.length
            ? `${String(referrals.length)} referred by clients, ${String(won)} won.`
            : 'Clients can refer businesses to you from their portal.'}
        </p>
      </header>
      {referrals.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {referrals.map((r) => {
            const label = r.referred_company
              ? `${r.referred_name}, ${r.referred_company}`
              : r.referred_name;
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-start gap-3 p-3"
                data-testid="referral"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{label}</span>
                  {r.referred_email ? (
                    <a href={`mailto:${r.referred_email}`} className="text-sm">
                      {r.referred_email}
                    </a>
                  ) : null}
                  <span className="text-sm text-fg-secondary">
                    Referred by{' '}
                    <Link href={`${base}/clients/${r.client_id}`} className="text-fg-secondary">
                      {r.client.name}
                    </Link>{' '}
                    <RelativeTime value={r.created_at} timeZone={ctx.workspace.timezone} />
                  </span>
                  {r.note ? <p className="text-base whitespace-pre-line">{r.note}</p> : null}
                </div>
                {admin ? (
                  <ReferralControls
                    name={label}
                    status={r.status}
                    leadHref={r.lead_client_id ? `${base}/clients/${r.lead_client_id}` : null}
                    setStatus={setReferralStatusAction.bind(null, slug, r.id)}
                    convert={convertReferralAction.bind(null, slug, r.id)}
                    clientsBase={`${base}/clients`}
                  />
                ) : (
                  <StatusBadge status={r.status} label={REFERRAL_STATUS_LABELS[r.status]} />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={Handshake}
          title="No referrals yet"
          description="When a client refers a business from their portal, it appears here."
        />
      )}
    </div>
  );
}
