import type { Metadata } from 'next';
import { RateForm } from '@/components/time/rate-form';
import { listMemberRates } from '@/features/time/queries';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { fromMinorUnits } from '@/lib/money';
import { saveMemberRateAction } from '../../../time/actions';

export const metadata: Metadata = { title: 'Rates' };

/** Owner/admin (settings layout): internal cost per hour for each member, used for margins. */
export default async function RatesPage({ params }: PageProps<'/app/[ws]/settings/rates'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const [members, rates] = await Promise.all([
    listMembers(ctx.workspace.id),
    listMemberRates(ctx.workspace.id),
  ]);
  const currency = ctx.workspace.currency;
  return (
    <section aria-labelledby="rates-heading" className="flex max-w-2xl flex-col gap-4">
      <div>
        <h2 id="rates-heading" className="text-lg font-semibold">
          Cost rates
        </h2>
        <p className="text-base text-fg-secondary">
          What each person costs the agency per hour, in {currency}. Only owners and admins see
          these; project margins use them. Billable rates are set on each project&apos;s Time view.
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {members.map((m) => {
          const rate = rates.find((r) => r.userId === m.id);
          return (
            <li key={m.id}>
              <RateForm
                label={`${m.name} (${currency} per hour)`}
                initial={rate ? fromMinorUnits(rate.costRateMinor, rate.currency) : ''}
                save={saveMemberRateAction.bind(null, ctx.workspace.slug, m.id)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
