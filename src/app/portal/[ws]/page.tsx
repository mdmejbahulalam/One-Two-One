import { CheckCircle2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { getProgressData } from '@/features/clients/hub';
import { requirePortal } from '@/features/portal/session';
import { onboardingProgress } from '@/lib/onboarding/progress';
import { createClient } from '@/lib/supabase/server';
import { fulfilFileRequestAction } from './actions';
import { FileRequestUpload } from './file-request-upload';

export const metadata: Metadata = { title: 'Your portal' };

export default async function PortalHome({ params }: PageProps<'/portal/[ws]'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  const [
    progressData,
    { data: responses },
    { data: requests },
    { data: proposals },
    { data: contracts },
  ] = await Promise.all([
    getProgressData(ctx.client.id),
    supabase
      .from('form_responses')
      .select('id, status, form:intake_forms(name, description)')
      .eq('client_id', ctx.client.id)
      .order('created_at'),
    supabase
      .from('file_requests')
      .select('id, title, description, status, due_date')
      .eq('client_id', ctx.client.id)
      .neq('status', 'cancelled')
      .order('created_at'),
    supabase
      .from('proposals')
      .select('id, title, status')
      .eq('client_id', ctx.client.id)
      .in('status', ['sent', 'viewed'])
      .order('sent_at', { ascending: false }),
    supabase
      .from('contracts')
      .select('id, number, status, body_snapshot')
      .eq('client_id', ctx.client.id)
      .order('created_at', { ascending: false }),
  ]);
  const progress = onboardingProgress(progressData);
  const slug = ctx.workspace.slug;
  return (
    <>
      <section aria-labelledby="welcome-heading" className="flex flex-col gap-3">
        <h1 id="welcome-heading" className="text-xl font-semibold">
          Getting started with {ctx.workspace.name}
        </h1>
        <ProgressBar value={progress.percent} label="Your onboarding progress" />
        <p className="text-base text-fg-secondary" data-testid="portal-progress">
          {progress.total === 0
            ? 'Nothing to do right now.'
            : progress.percent === 100
              ? 'All done. Thank you!'
              : `${String(progress.percent)}% done (${String(progress.done)} of ${String(progress.total)})`}
        </p>
      </section>

      {(proposals ?? []).length + (contracts ?? []).length > 0 ? (
        <section aria-labelledby="sales-heading" className="flex flex-col gap-3">
          <h2 id="sales-heading" className="text-lg font-semibold">
            Proposals and contracts
          </h2>
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {(proposals ?? []).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="min-w-0 flex-1 font-medium">{p.title}</span>
                <Button asChild variant="primary" size="sm">
                  <Link href={`/portal/${slug}/proposals/${p.id}`}>
                    Review proposal<span className="sr-only"> {p.title}</span>
                  </Link>
                </Button>
              </li>
            ))}
            {(contracts ?? []).map((c) => {
              const title = (c.body_snapshot as { title?: string }).title ?? c.number;
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="min-w-0 flex-1 font-medium">{title}</span>
                  {c.status === 'sent' ? (
                    <Button asChild variant="primary" size="sm">
                      <Link href={`/portal/${slug}/contracts/${c.id}`}>
                        Sign contract<span className="sr-only"> {title}</span>
                      </Link>
                    </Button>
                  ) : (
                    <Link href={`/portal/${slug}/contracts/${c.id}`}>
                      {c.status === 'signed' ? 'Signed' : 'View'}
                      <span className="sr-only"> contract {title}</span>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="forms-heading" className="flex flex-col gap-3">
        <h2 id="forms-heading" className="text-lg font-semibold">
          Forms
        </h2>
        {(responses ?? []).length === 0 ? (
          <p className="text-base text-fg-secondary">No forms to fill in.</p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {(responses ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{r.form.name}</span>
                  {r.form.description ? (
                    <span className="text-sm text-fg-secondary">{r.form.description}</span>
                  ) : null}
                </div>
                {r.status === 'submitted' ? (
                  <StatusBadge status="submitted" label="Submitted" />
                ) : (
                  <Button asChild variant="primary" size="sm">
                    <Link href={`/portal/${slug}/forms/${r.id}`}>
                      Fill in<span className="sr-only"> {r.form.name}</span>
                    </Link>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="requests-heading" className="flex flex-col gap-3">
        <h2 id="requests-heading" className="text-lg font-semibold">
          Files we need from you
        </h2>
        {(requests ?? []).length === 0 ? (
          <p className="text-base text-fg-secondary">No files requested.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {(requests ?? []).map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-2 rounded-lg border border-border-subtle p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.title}</span>
                  {r.status === 'fulfilled' ? (
                    <span className="flex items-center gap-1 text-sm text-success">
                      <CheckCircle2 className="size-4" aria-hidden /> Received
                    </span>
                  ) : r.due_date ? (
                    <span className="text-sm text-fg-muted">Due {r.due_date}</span>
                  ) : null}
                </div>
                {r.description ? (
                  <p className="text-sm text-fg-secondary">{r.description}</p>
                ) : null}
                {r.status === 'open' ? (
                  <FileRequestUpload
                    title={r.title}
                    upload={fulfilFileRequestAction.bind(null, slug, r.id)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
