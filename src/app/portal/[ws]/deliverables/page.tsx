import { PackageCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Deliverables' };

const LABELS = {
  shared: 'Ready for review',
  approved: 'Approved',
  changes_requested: 'Changes requested',
} as const;

export default async function PortalDeliverables({
  params,
}: PageProps<'/portal/[ws]/deliverables'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  // RLS returns only this client's shared / approved / changes-requested deliverables.
  const { data } = await supabase
    .from('deliverables')
    .select('id, title, status, shared_at, project:projects(name)')
    .eq('client_id', ctx.client.id)
    .order('shared_at', { ascending: false });
  const rows = data ?? [];
  return (
    <section aria-labelledby="deliverables-heading" className="flex flex-col gap-4">
      <h1 id="deliverables-heading" className="text-xl font-semibold">
        Deliverables
      </h1>
      {rows.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="Nothing to review yet"
          description="When the team shares work with you, it appears here."
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {rows.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <Link
                  href={`/portal/${ctx.workspace.slug}/deliverables/${d.id}`}
                  className="font-medium"
                >
                  {d.title}
                </Link>
                <span className="text-sm text-fg-muted">
                  {d.project.name}
                  {d.shared_at ? (
                    <>
                      {' · shared '}
                      <RelativeTime value={d.shared_at} timeZone={ctx.workspace.timezone} />
                    </>
                  ) : null}
                </span>
              </div>
              <StatusBadge
                status={d.status}
                label={d.status in LABELS ? LABELS[d.status as keyof typeof LABELS] : d.status}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
