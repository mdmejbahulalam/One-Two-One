import type { Metadata } from 'next';
import { WorkspaceForm } from '@/components/forms/workspace-form';
import { requireWorkspace } from '@/lib/auth/session';
import { updateGeneralAction } from '../actions';

export const metadata: Metadata = { title: 'General settings' };

export default async function GeneralSettingsPage({
  params,
}: PageProps<'/app/[ws]/settings/general'>) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  return (
    <section aria-labelledby="general-heading" className="glass flex max-w-xl flex-col gap-4 p-6">
      <h2 id="general-heading" className="text-md font-semibold text-fg">
        Workspace
      </h2>
      <WorkspaceForm
        action={updateGeneralAction.bind(null, workspace.slug)}
        initial={{
          name: workspace.name,
          slug: workspace.slug,
          timezone: workspace.timezone,
          currency: workspace.currency,
        }}
        submitLabel="Save changes"
        successMessage="Saved."
      />
    </section>
  );
}
