import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { RelativeTime } from '@/components/ui/relative-time';
import { StatTile } from '@/components/ui/stat-tile';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Overview' };

interface Overview {
  workspaces: number;
  suspended: number;
  new_workspaces_30d: number;
  active_workspaces_30d: number;
  users: number;
  new_users_30d: number;
  clients: number;
  plans: Record<string, number>;
  failed_jobs_7d: number;
  jobs: {
    job: string;
    status: string;
    started_at: string;
    processed: number;
    error: string | null;
  }[];
  emails: Record<string, number>;
}

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_overview');
  if (error) throw new Error('Could not load the overview.');
  const o = data as unknown as Overview;
  const n = (v: number | undefined) => String(v ?? 0);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Overview</h1>
      <section aria-label="Totals" className="grid gap-3 sm:grid-cols-4">
        <StatTile
          label="Workspaces"
          value={n(o.workspaces)}
          hint={`${n(o.new_workspaces_30d)} new in 30 days`}
        />
        <StatTile
          label="Active in 30 days"
          value={n(o.active_workspaces_30d)}
          hint={`${n(o.suspended)} suspended`}
        />
        <StatTile label="Users" value={n(o.users)} hint={`${n(o.new_users_30d)} new in 30 days`} />
        <StatTile label="Clients managed" value={n(o.clients)} />
      </section>
      <section aria-labelledby="plans" className="flex flex-col gap-2">
        <h2 id="plans" className="text-lg font-semibold">
          Plans
        </h2>
        <p className="text-base">
          {['free', 'pro', 'agency']
            .map((p) => `${p[0]?.toUpperCase() ?? ''}${p.slice(1)}: ${n(o.plans[p])}`)
            .join(' · ')}
        </p>
      </section>
      <section aria-labelledby="jobs" className="flex flex-col gap-2">
        <h2 id="jobs" className="text-lg font-semibold">
          Scheduled jobs
        </h2>
        <p className="text-sm text-fg-secondary">
          {n(o.failed_jobs_7d)} failed runs in the last 7 days.
        </p>
        {o.jobs.length ? (
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
            {o.jobs.map((j) => (
              <li key={j.job} className="flex flex-wrap items-center gap-3 p-3">
                <span className="w-40 font-medium">{j.job}</span>
                <Badge
                  tone={
                    j.status === 'failed' ? 'danger' : j.status === 'running' ? 'info' : 'success'
                  }
                >
                  {j.status}
                </Badge>
                <span className="text-sm text-fg-secondary">
                  <RelativeTime value={j.started_at} timeZone="UTC" /> · {String(j.processed)}{' '}
                  processed
                </span>
                {j.error ? <span className="w-full text-sm text-danger">{j.error}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">No job has run yet.</p>
        )}
      </section>
      <section aria-labelledby="emails" className="flex flex-col gap-2">
        <h2 id="emails" className="text-lg font-semibold">
          Emails in the last 7 days
        </h2>
        <p className="text-base">
          Sent {n(o.emails.sent)} · Queued {n(o.emails.queued)} · Sending {n(o.emails.sending)} ·
          Failed {n(o.emails.failed)}
        </p>
      </section>
    </div>
  );
}
