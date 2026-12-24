import type { Metadata } from 'next';
import { ProgressBar } from '@/components/ui/progress-bar';
import { WarningList } from '@/components/warnings/warning-list';
import { listWarnings } from '@/features/warnings/queries';
import { getClientHub, getProgressData } from '@/features/clients/hub';
import { listMembers } from '@/features/workspace/members';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { fromMinorUnits } from '@/lib/money';
import { onboardingProgress } from '@/lib/onboarding/progress';
import {
  addTagAction,
  removeTagAction,
  setAssigneesAction,
  trashClientAction,
  updateClientAction,
} from '../actions';
import { ClientForm } from '../client-form';
import { snoozeWarningAction } from '../../warnings/actions';
import { AssigneesEditor, TagsEditor, TrashClientButton } from './overview-controls';

export const metadata: Metadata = { title: 'Client overview' };

export default async function ClientOverviewPage({ params }: PageProps<'/app/[ws]/clients/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const [members, progressData, warnings] = await Promise.all([
    listMembers(ctx.workspace.id),
    getProgressData(client.id),
    listWarnings(ctx.workspace.id, client.id),
  ]);
  const progress = onboardingProgress(progressData);
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const slug = ctx.workspace.slug;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="details-heading" className="flex flex-col gap-4">
        <h2 id="details-heading" className="text-lg font-semibold">
          Details
        </h2>
        <ClientForm
          action={updateClientAction.bind(null, slug, client.id)}
          currency={client.currency}
          submitLabel="Save changes"
          initial={{
            name: client.name,
            website: client.website ?? '',
            industry: client.industry ?? '',
            status: client.status,
            renewal_date: client.renewalDate ?? '',
            monthly_value:
              client.monthlyValueMinor > 0
                ? fromMinorUnits(client.monthlyValueMinor, client.currency)
                : '',
          }}
        />
      </section>
      <aside className="flex flex-col gap-6">
        {warnings.length ? (
          <section aria-labelledby="client-warnings-heading" className="flex flex-col gap-2">
            <h2 id="client-warnings-heading" className="text-lg font-semibold">
              Warnings
            </h2>
            <WarningList
              warnings={warnings}
              base={`/app/${slug}`}
              showClient={false}
              snooze={snoozeWarningAction.bind(null, slug)}
            />
          </section>
        ) : null}
        <section aria-labelledby="progress-heading" className="flex flex-col gap-2">
          <h2 id="progress-heading" className="text-lg font-semibold">
            Onboarding
          </h2>
          <ProgressBar value={progress.percent} label="Onboarding progress" />
          <p className="text-base text-fg-secondary" data-testid="onboarding-progress">
            {progress.total === 0
              ? 'Nothing to collect yet.'
              : `${String(progress.percent)}% complete (${String(progress.done)} of ${String(progress.total)})`}
          </p>
        </section>
        <TagsEditor
          tags={client.tags}
          add={addTagAction.bind(null, slug, [client.id])}
          remove={removeTagAction.bind(null, slug, client.id)}
        />
        {isAdmin ? (
          <>
            <AssigneesEditor
              members={members.map((m) => ({ id: m.id, name: m.name }))}
              selected={client.assignees.map((a) => a.id)}
              save={setAssigneesAction.bind(null, slug, client.id)}
            />
            <TrashClientButton
              name={client.name}
              trash={trashClientAction.bind(null, slug, client.id)}
            />
          </>
        ) : null}
      </aside>
    </div>
  );
}
