import { ScrollText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Log' };

const LABELS: Record<string, string> = {
  'workspace.viewed': 'opened',
  'workspace.plan_changed': 'changed the plan of',
  'workspace.suspended': 'suspended',
  'workspace.unsuspended': 'lifted the suspension of',
};

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function detail(action: string, d: Record<string, unknown>): string {
  if (action === 'workspace.plan_changed') {
    const note = text(d.note);
    return `${text(d.from)} → ${text(d.to)}${note ? ` (${note})` : ''}`;
  }
  if (action === 'workspace.suspended') return text(d.reason);
  return '';
}

/** Everything platform admins did, newest first. */
export default async function AdminLogPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_audit', { p_limit: 300 });
  if (error) throw new Error('Could not load the log.');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Log</h1>
      <p className="text-base text-fg-secondary">
        What platform admins did. Entries cannot be changed.
      </p>
      {data.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {data.map((e) => (
            <li key={e.id} className="flex flex-col gap-0.5 p-3" data-testid="admin-log">
              <span>
                <span className="font-medium">
                  {(e.actor as string | null) ?? 'A removed admin'}
                </span>{' '}
                {LABELS[e.action] ?? e.action}{' '}
                {e.workspace_id && e.workspace ? (
                  <Link href={`/admin/workspaces/${e.workspace_id}`}>{e.workspace}</Link>
                ) : (
                  'a deleted workspace'
                )}
              </span>
              <span className="text-sm text-fg-secondary">
                <RelativeTime value={e.at} timeZone="UTC" />
                {detail(e.action, e.details as Record<string, unknown>)
                  ? ` · ${detail(e.action, e.details as Record<string, unknown>)}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={ScrollText}
          title="Nothing logged yet"
          description="Actions in this console appear here."
        />
      )}
    </div>
  );
}
