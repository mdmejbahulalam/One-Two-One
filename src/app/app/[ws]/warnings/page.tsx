import { ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { WarningList } from '@/components/warnings/warning-list';
import { EmptyState } from '@/components/ui/states';
import { listWarnings } from '@/features/warnings/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { snoozeWarningAction } from './actions';

export const metadata: Metadata = { title: 'Warnings' };

/** Every open warning on the clients the caller can see. */
export default async function WarningsPage({ params }: PageProps<'/app/[ws]/warnings'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const base = `/app/${ctx.workspace.slug}`;
  const warnings = await listWarnings(ctx.workspace.id);
  const serious = warnings.filter((w) => w.severity === 'danger').length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Warnings</h1>
          <p className="text-base text-fg-secondary">
            {warnings.length
              ? `${String(warnings.length)} open, ${String(serious)} serious. Snoozing hides a warning from the team for a week.`
              : 'Late payments, slow replies and scope creep show up here.'}
          </p>
        </div>
        {hasRole(ctx.role, ['owner', 'admin']) ? (
          <Link href={`${base}/settings/warnings`} className="text-base">
            Change thresholds
          </Link>
        ) : null}
      </div>
      {warnings.length ? (
        <section aria-label="Open warnings" className="glass p-4">
          <WarningList
            warnings={warnings}
            base={base}
            snooze={snoozeWarningAction.bind(null, ctx.workspace.slug)}
          />
        </section>
      ) : (
        <EmptyState
          icon={ShieldCheck}
          title="No warnings"
          description="Every account looks healthy right now."
        />
      )}
    </div>
  );
}
