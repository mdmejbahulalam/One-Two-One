import { Smile } from 'lucide-react';
import type { Metadata } from 'next';
import { FeedbackAnswerForm } from '@/components/growth/growth-controls';
import { EmptyState } from '@/components/ui/states';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';
import { answerFeedbackAction } from '../growth-actions';

export const metadata: Metadata = { title: 'Feedback' };

export default async function PortalFeedbackPage({ params }: PageProps<'/portal/[ws]/feedback'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  // RLS returns only this client's requests.
  const { data } = await supabase
    .from('feedback_requests')
    .select('id, question, score, comment, responded_at')
    .eq('client_id', ctx.client.id)
    .order('created_at', { ascending: false })
    .limit(50);
  const requests = data ?? [];
  const open = requests.find((r) => !r.responded_at);
  const past = requests.filter((r) => r.responded_at);
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">Feedback</h1>
        <p className="text-base text-fg-secondary">
          Tell {ctx.workspace.name} how they are doing. It takes a few seconds.
        </p>
      </header>
      {open ? (
        <FeedbackAnswerForm
          question={open.question}
          answer={answerFeedbackAction.bind(null, ctx.workspace.slug, open.id)}
        />
      ) : null}
      {past.length ? (
        <section aria-labelledby="past-feedback" className="flex flex-col gap-2">
          <h2 id="past-feedback" className="text-lg font-semibold">
            Your answers
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {past.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 p-3">
                <span className="text-sm text-fg-secondary">{r.question}</span>
                <span className="font-medium">{`${String(r.score)}/10`}</span>
                {r.comment ? <p className="text-base whitespace-pre-line">{r.comment}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!open && !past.length ? (
        <EmptyState
          icon={Smile}
          title="Nothing to answer"
          description="When the team asks for your feedback, it appears here."
        />
      ) : null}
    </div>
  );
}
