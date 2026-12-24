import { Smile } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionButton, AskFeedbackForm } from '@/components/growth/growth-controls';
import { Badge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { StatTile } from '@/components/ui/stat-tile';
import { EmptyState } from '@/components/ui/states';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { addDaysToDate, todayInTimeZone } from '@/lib/dates';
import { nps } from '@/lib/growth';
import { createClient } from '@/lib/supabase/server';
import { askFeedbackAction, cancelFeedbackAction } from './actions';

export const metadata: Metadata = { title: 'Feedback' };

function tone(score: number): 'success' | 'warning' | 'danger' {
  if (score >= 9) return 'success';
  return score >= 7 ? 'warning' : 'danger';
}

/** Client satisfaction: NPS for the last 12 months, open requests and answers. */
export default async function FeedbackPage({ params }: PageProps<'/app/[ws]/feedback'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const base = `/app/${ctx.workspace.slug}`;
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const supabase = await createClient();
  const [{ data: requests }, { data: clients }] = await Promise.all([
    supabase
      .from('feedback_requests')
      .select(
        'id, question, score, comment, created_at, responded_at, client_id, client:clients!inner(name)',
      )
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('clients')
      .select('id, name')
      .is('deleted_at', null)
      .neq('status', 'ended')
      .order('name'),
  ]);
  const all = requests ?? [];
  const open = all.filter((r) => !r.responded_at);
  const answered = all.filter((r) => r.responded_at && r.score !== null);
  const yearAgo = addDaysToDate(todayInTimeZone(ctx.workspace.timezone), -365);
  const result = nps(
    answered.filter((r) => (r.responded_at ?? '').slice(0, 10) >= yearAgo).map((r) => r.score ?? 0),
  );
  const openClients = new Set(open.map((r) => r.client_id));
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Feedback</h1>
        <p className="text-base text-fg-secondary">
          Ask clients how likely they are to recommend you. They answer in their portal.
        </p>
      </header>
      <section aria-label="Last 12 months" className="grid gap-3 sm:grid-cols-4">
        <StatTile
          label="Net Promoter Score"
          value={result.score === null ? '—' : String(result.score)}
          hint="Last 12 months, −100 to 100"
        />
        <StatTile label="Promoters (9–10)" value={String(result.promoters)} />
        <StatTile label="Passives (7–8)" value={String(result.passives)} />
        <StatTile label="Detractors (0–6)" value={String(result.detractors)} />
      </section>
      <AskFeedbackForm
        clients={(clients ?? [])
          .filter((c) => !openClients.has(c.id))
          .map((c) => ({ value: c.id, label: c.name }))}
        ask={askFeedbackAction.bind(null, ctx.workspace.slug)}
      />
      {open.length ? (
        <section aria-labelledby="open-feedback" className="flex flex-col gap-2">
          <h2 id="open-feedback" className="text-lg font-semibold">
            Waiting for an answer
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {open.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <Link href={`${base}/clients/${r.client_id}`} className="font-medium">
                    {r.client.name}
                  </Link>
                  <span className="text-sm text-fg-secondary">
                    Asked <RelativeTime value={r.created_at} timeZone={ctx.workspace.timezone} />
                  </span>
                </span>
                {admin ? (
                  <ActionButton
                    label="Withdraw"
                    ariaLabel={`Withdraw request: ${r.client.name}`}
                    success="Request withdrawn."
                    action={cancelFeedbackAction.bind(null, ctx.workspace.slug, r.id)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {answered.length ? (
        <section aria-labelledby="answers" className="flex flex-col gap-2">
          <h2 id="answers" className="text-lg font-semibold">
            Answers
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {answered.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 p-3" data-testid="feedback-answer">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={tone(r.score ?? 0)}>{`${String(r.score)}/10`}</Badge>
                  <Link href={`${base}/clients/${r.client_id}`} className="font-medium">
                    {r.client.name}
                  </Link>
                  <span className="text-sm text-fg-secondary">
                    <RelativeTime
                      value={r.responded_at ?? r.created_at}
                      timeZone={ctx.workspace.timezone}
                    />
                  </span>
                </span>
                {r.comment ? <p className="text-base whitespace-pre-line">{r.comment}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : open.length ? null : (
        <EmptyState
          icon={Smile}
          title="No feedback yet"
          description="Ask a client above; their answer appears here."
        />
      )}
    </div>
  );
}
