import { Trash2 } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/ui/states';
import { TRASH_RETENTION_DAYS } from '@/config/limits';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { restoreClientAction } from '../../../clients/actions';
import { TrashList } from './trash-list';

export const metadata: Metadata = { title: 'Trash' };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until a trashed client is past the restore window. */
function daysLeft(deletedAt: string): number {
  const purgeAt = new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((purgeAt - Date.now()) / DAY_MS));
}

export default async function TrashPage({ params }: PageProps<'/app/[ws]/settings/trash'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const { data } = await supabase
    .from('clients')
    .select('id, name, deleted_at')
    .eq('workspace_id', ctx.workspace.id)
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });
  const rows = (data ?? []).flatMap((c) =>
    c.deleted_at
      ? [{ id: c.id, name: c.name, deletedAt: c.deleted_at, daysLeft: daysLeft(c.deleted_at) }]
      : [],
  );
  return (
    <section aria-labelledby="trash-heading" className="flex flex-col gap-4">
      <div>
        <h2 id="trash-heading" className="text-lg font-semibold">
          Trash
        </h2>
        <p className="text-base text-fg-secondary">
          Clients stay here for {TRASH_RETENTION_DAYS} days and can be restored with all their data.
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="Trash is empty"
          description="Clients you remove show up here."
        />
      ) : (
        <TrashList
          rows={rows}
          timeZone={ctx.workspace.timezone}
          restore={restoreClientAction.bind(null, ctx.workspace.slug)}
        />
      )}
    </section>
  );
}
