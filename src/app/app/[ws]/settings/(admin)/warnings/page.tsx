import type { Metadata } from 'next';
import { WarningSettingsForm } from '@/components/warnings/settings-form';
import { getWarningSettings } from '@/features/warnings/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { saveWarningSettingsAction } from '../../../warnings/actions';

export const metadata: Metadata = { title: 'Warning thresholds' };

/** Owner/admin (settings layout): when each warning starts. Blank turns a warning off. */
export default async function WarningSettingsPage({
  params,
}: PageProps<'/app/[ws]/settings/warnings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const settings = await getWarningSettings(ctx.workspace.id);
  return (
    <section aria-labelledby="warnings-heading" className="flex max-w-2xl flex-col gap-4">
      <div>
        <h2 id="warnings-heading" className="text-lg font-semibold">
          Warning thresholds
        </h2>
        <p className="text-base text-fg-secondary">
          When a warning appears for the team. A warning turns serious at twice its threshold. Leave
          a box blank to turn that warning off.
        </p>
      </div>
      <WarningSettingsForm
        initial={settings}
        save={saveWarningSettingsAction.bind(null, ctx.workspace.slug)}
      />
    </section>
  );
}
