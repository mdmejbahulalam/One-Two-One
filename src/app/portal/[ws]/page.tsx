import { CheckCircle2, Circle } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { RelativeTime } from '@/components/ui/relative-time';
import { getProgressData } from '@/features/clients/hub';
import { type AttentionItem, getPortalHome } from '@/features/portal/home';
import { requirePortal } from '@/features/portal/session';
import { onboardingProgress } from '@/lib/onboarding/progress';
import { createClient } from '@/lib/supabase/server';
import { fulfilFileRequestAction } from './actions';
import { FileRequestUpload } from './file-request-upload';

export const metadata: Metadata = { title: 'Your portal' };

const ATTENTION_LABELS: Record<AttentionItem['kind'], string> = {
  deliverable: 'Deliverable',
  change: 'Change request',
  proposal: 'Proposal',
  contract: 'Contract',
  invoice: 'Invoice',
  file: 'File request',
  form: 'Form',
};

export default async function PortalHome({ params }: PageProps<'/portal/[ws]'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  const [progressData, { data: responses }, { data: requests }, home] = await Promise.all([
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
    getPortalHome(ws, ctx.client.id),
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

      <section aria-labelledby="attention-heading" className="flex flex-col gap-3">
        <h2 id="attention-heading" className="text-lg font-semibold">
          Needs your attention
        </h2>
        {home.items.length === 0 ? (
          <p className="text-base text-fg-secondary">
            Nothing waiting for you. We will let you know.
          </p>
        ) : (
          <ul
            className="divide-y divide-border-subtle rounded-lg border border-border-subtle"
            data-testid="attention-list"
          >
            {home.items.map((item) => (
              <li key={item.key} className="flex flex-wrap items-center gap-3 p-3">
                <span className="text-sm text-fg-muted">{ATTENTION_LABELS[item.kind]}</span>
                <span className="min-w-0 flex-1 font-medium">{item.title}</span>
                {item.href ? (
                  <Button asChild variant="primary" size="sm">
                    <Link href={item.href}>
                      {item.action}
                      <span className="sr-only"> {item.title}</span>
                    </Link>
                  </Button>
                ) : (
                  <span className="text-sm text-fg-secondary">{item.action}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {home.projects.length > 0 ? (
        <section aria-labelledby="projects-heading" className="flex flex-col gap-3">
          <h2 id="projects-heading" className="text-lg font-semibold">
            Your projects
          </h2>
          {home.projects.map((p) => {
            const done = p.milestones.filter((m) => m.done).length;
            const percent = p.milestones.length
              ? Math.round((done / p.milestones.length) * 100)
              : 0;
            return (
              <article
                key={p.id}
                aria-labelledby={`project-${p.id}`}
                className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id={`project-${p.id}`} className="font-semibold">
                    {p.name}
                  </h3>
                  {p.endDate ? (
                    <span className="text-sm text-fg-muted">Planned to finish {p.endDate}</span>
                  ) : null}
                </div>
                {p.milestones.length > 0 ? (
                  <>
                    <ProgressBar value={percent} label={`${p.name} progress`} />
                    <ol className="flex flex-col gap-1">
                      {p.milestones.map((m) => (
                        <li key={m.id} className="flex items-center gap-2 text-base">
                          {m.done ? (
                            <CheckCircle2 className="size-4 text-success" aria-hidden />
                          ) : (
                            <Circle className="size-4 text-fg-muted" aria-hidden />
                          )}
                          <span className="flex-1">
                            {m.title}
                            <span className="sr-only">{m.done ? ' (done)' : ' (to do)'}</span>
                          </span>
                          {m.due ? <span className="text-sm text-fg-muted">{m.due}</span> : null}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <p className="text-sm text-fg-secondary">Milestones will appear here.</p>
                )}
              </article>
            );
          })}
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

      <section aria-labelledby="activity-heading" className="flex flex-col gap-3">
        <h2 id="activity-heading" className="text-lg font-semibold">
          Recent activity
        </h2>
        {home.activity.length === 0 ? (
          <p className="text-base text-fg-secondary">No activity yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {home.activity.map((a) => (
              <li key={a.id} className="flex flex-wrap gap-2 text-base">
                <span className="flex-1">{a.subject}</span>
                <span className="text-sm text-fg-muted">
                  <RelativeTime value={a.created_at} timeZone={ctx.workspace.timezone} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
