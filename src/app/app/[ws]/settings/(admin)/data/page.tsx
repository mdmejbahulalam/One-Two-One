import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/dates';
import { formatBytes } from '@/lib/files/format';
import { createClient } from '@/lib/supabase/server';
import { cancelDeletionAction, requestDeletionAction, requestExportAction } from './actions';
import { DeleteWorkspaceDialog, RunButton } from './data-controls';

export const metadata: Metadata = { title: 'Data and deletion' };

const EXPORT_LABELS: Record<string, string> = {
  queued: 'Queued',
  running: 'Preparing',
  ready: 'Ready',
  failed: 'Failed',
  expired: 'Expired',
};

/** Export (owner/admin) and workspace deletion (owner), spec §9 data rights. */
export default async function DataPage({ params }: PageProps<'/app/[ws]/settings/data'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [{ data: exports }, { data: wsRow }] = await Promise.all([
    supabase
      .from('data_exports')
      .select('id, status, size_bytes, expires_at, created_at')
      .eq('workspace_id', ctx.workspace.id)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase.from('workspaces').select('deletion_requested_at').eq('id', ctx.workspace.id).single(),
  ]);
  const slug = ctx.workspace.slug;
  const tz = ctx.workspace.timezone;
  const now = new Date();
  const pendingDeletion = wsRow?.deletion_requested_at
    ? new Date(new Date(wsRow.deletion_requested_at).getTime() + 7 * 86_400_000)
    : null;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section aria-labelledby="export-heading" className="flex flex-col gap-3">
        <h2 id="export-heading" className="text-lg font-semibold">
          Export your data
        </h2>
        <p className="text-base text-fg-secondary">
          A ZIP with every table as CSV and JSON plus a manifest of your files. We email you a link
          when it is ready; it works for 24 hours.
        </p>
        <div>
          <RunButton
            label="Request export"
            variant="primary"
            run={requestExportAction.bind(null, slug)}
            success="Export requested. We will email you when it is ready."
          />
        </div>
        {exports?.length ? (
          <ul
            className="divide-y divide-border-subtle rounded-lg border border-border-subtle"
            data-testid="exports"
          >
            {exports.map((e) => {
              const live = e.status === 'ready' && e.expires_at && new Date(e.expires_at) > now;
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="num">{formatDateTime(e.created_at, tz)}</span>
                  <StatusBadge
                    status={live || e.status !== 'ready' ? e.status : 'expired'}
                    label={
                      EXPORT_LABELS[live || e.status !== 'ready' ? e.status : 'expired'] ?? e.status
                    }
                  />
                  {e.size_bytes ? (
                    <span className="text-sm text-fg-secondary">{formatBytes(e.size_bytes)}</span>
                  ) : null}
                  {live ? (
                    <a className="ml-auto" href={`/app/${slug}/settings/data/exports/${e.id}`}>
                      Download
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {ctx.role === 'owner' ? (
        <section
          aria-labelledby="delete-heading"
          className="flex flex-col gap-3 rounded-lg border border-danger-solid/40 p-4"
        >
          <h2 id="delete-heading" className="text-lg font-semibold">
            Delete workspace
          </h2>
          {pendingDeletion ? (
            <>
              <p role="status" className="text-base">
                This workspace will be permanently deleted on{' '}
                <strong>{formatDateTime(pendingDeletion, tz)}</strong>.
              </p>
              <div>
                <RunButton
                  label="Cancel deletion"
                  variant="primary"
                  run={cancelDeletionAction.bind(null, slug)}
                  success="Deletion cancelled."
                />
              </div>
            </>
          ) : (
            <>
              <p className="text-base text-fg-secondary">
                Deletion starts a 7-day grace period. After that, the workspace and all its data and
                files are removed for good.{' '}
                <Link href={`/app/${slug}/settings/billing`}>Cancel any paid plan</Link> first.
              </p>
              <div>
                <DeleteWorkspaceDialog
                  name={ctx.workspace.name}
                  request={requestDeletionAction.bind(null, slug)}
                />
              </div>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
