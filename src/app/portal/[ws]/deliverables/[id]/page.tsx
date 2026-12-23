import { Download, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { DecisionForm } from '@/components/scope/decision-form';
import { StatusBadge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';
import { decideDeliverableAction } from '../../scope-actions';

export const metadata: Metadata = { title: 'Review deliverable' };

const DECISION_LABELS = {
  approved: 'Approved',
  changes_requested: 'Changes requested',
  rejected: 'Rejected',
} as const;

/**
 * View a shared deliverable (images and PDFs preview inline through a 5-minute signed
 * URL) and approve it or request changes. Any id that is not this client's shared work
 * is a 404, so other clients' ids cannot be probed.
 */
export default async function PortalDeliverable({
  params,
}: PageProps<'/portal/[ws]/deliverables/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: d } = await supabase
    .from('deliverables')
    .select(
      'id, title, description, url, status, revisions_used, shared_at, project:projects(name), file:files(id, name, mime_type)',
    )
    .eq('id', id)
    .eq('client_id', ctx.client.id)
    .maybeSingle();
  if (!d) notFound();
  const { data: history } = await supabase
    .from('approvals')
    .select('id, decision, comment, decided_by_kind, created_at')
    .eq('deliverable_id', d.id)
    .order('created_at', { ascending: false });
  const fileUrl = d.file ? `/api/files/${d.file.id}` : null;
  const mime = d.file?.mime_type ?? '';
  return (
    <article aria-labelledby="deliverable-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={`/portal/${ctx.workspace.slug}/deliverables`} className="text-sm">
          ← All deliverables
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="deliverable-title" className="text-xl font-semibold">
            {d.title}
          </h1>
          <StatusBadge
            status={d.status}
            label={
              d.status === 'shared'
                ? 'Ready for review'
                : d.status === 'approved'
                  ? 'Approved'
                  : 'Changes requested'
            }
          />
        </div>
        <p className="text-sm text-fg-muted">
          {d.project.name}
          {d.shared_at ? (
            <>
              {' · shared '}
              <RelativeTime value={d.shared_at} timeZone={ctx.workspace.timezone} />
            </>
          ) : null}
        </p>
        {d.description ? <p className="whitespace-pre-wrap">{d.description}</p> : null}
      </header>

      {fileUrl && mime.startsWith('image/') ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL, not optimisable
        <img
          src={`${fileUrl}?inline=1`}
          alt={`Preview of ${d.title}`}
          className="max-h-[70vh] w-full rounded-lg border border-border-subtle object-contain"
        />
      ) : null}
      {fileUrl && mime === 'application/pdf' ? (
        <iframe
          src={`${fileUrl}?inline=1`}
          title={`Preview of ${d.title}`}
          className="h-[70vh] w-full rounded-lg border border-border-subtle"
        />
      ) : null}
      <div className="flex flex-wrap gap-3">
        {fileUrl && d.file ? (
          <a href={fileUrl} className="inline-flex items-center gap-1">
            <Download className="size-4" aria-hidden /> Download {d.file.name}
          </a>
        ) : null}
        {d.url ? (
          <a
            href={d.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1"
          >
            <ExternalLink className="size-4" aria-hidden /> Open link
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
      </div>

      {d.status === 'shared' ? (
        <section
          aria-labelledby="decide-heading"
          className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
        >
          <h2 id="decide-heading" className="text-lg font-semibold">
            Your decision
          </h2>
          <p className="text-sm text-fg-secondary">
            Approve it, or tell the team what to change. Revisions used so far: {d.revisions_used}.
          </p>
          <DecisionForm
            subject={d.title}
            kind="deliverable"
            decide={decideDeliverableAction.bind(null, ctx.workspace.slug, d.id)}
          />
        </section>
      ) : null}

      <section aria-labelledby="history-heading" className="flex flex-col gap-3">
        <h2 id="history-heading" className="text-lg font-semibold">
          History
        </h2>
        {(history ?? []).length === 0 ? (
          <p className="text-base text-fg-secondary">No decisions yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(history ?? []).map((h) => (
              <li key={h.id} className="rounded-lg border border-border-subtle p-3">
                <p className="text-sm text-fg-muted">
                  {DECISION_LABELS[h.decision]} by{' '}
                  {h.decided_by_kind === 'client'
                    ? ctx.client.name
                    : `${ctx.workspace.name} on your behalf`}{' '}
                  · <RelativeTime value={h.created_at} timeZone={ctx.workspace.timezone} />
                </p>
                {h.comment ? <p className="whitespace-pre-wrap">{h.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
