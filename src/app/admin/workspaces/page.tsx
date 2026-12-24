import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { formatBytes } from '@/lib/files/format';
import { createClient } from '@/lib/supabase/server';
import { Building2 } from 'lucide-react';

export const metadata: Metadata = { title: 'Workspaces' };

export default async function AdminWorkspacesPage({
  searchParams,
}: PageProps<'/admin/workspaces'>) {
  const { q } = await searchParams;
  const search = typeof q === 'string' ? q.slice(0, 100) : '';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_workspaces', {
    p_search: search,
    p_limit: 200,
  });
  if (error) throw new Error('Could not load workspaces.');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Workspaces</h1>
      <form role="search" className="flex max-w-md gap-2">
        <Input
          name="q"
          defaultValue={search}
          aria-label="Search workspaces"
          placeholder="Name, slug or owner email"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {data.length ? (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
          <table className="w-full text-left text-base">
            <thead className="text-sm text-fg-secondary">
              <tr>
                <th className="p-2 font-medium">Workspace</th>
                <th className="p-2 font-medium">Owner</th>
                <th className="p-2 font-medium">Plan</th>
                <th className="p-2 text-right font-medium">Members</th>
                <th className="p-2 text-right font-medium">Clients</th>
                <th className="p-2 text-right font-medium">Storage</th>
                <th className="p-2 font-medium">Last activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {data.map((w) => (
                <tr key={w.id} data-testid="admin-workspace">
                  <td className="p-2">
                    <Link href={`/admin/workspaces/${w.id}`} className="font-medium">
                      {w.name}
                    </Link>{' '}
                    {w.suspended_at ? <Badge tone="danger">Suspended</Badge> : null}
                    {w.deletion_requested_at ? <Badge tone="warning">Deleting</Badge> : null}
                    <span className="block text-sm text-fg-secondary">{w.slug}</span>
                  </td>
                  <td className="p-2 text-sm">{w.owner_email}</td>
                  <td className="p-2">{w.plan}</td>
                  <td className="num p-2 text-right">{String(w.members)}</td>
                  <td className="num p-2 text-right">{String(w.clients)}</td>
                  <td className="num p-2 text-right">{formatBytes(w.storage_bytes)}</td>
                  <td className="p-2 text-sm">
                    {w.last_activity ? (
                      <RelativeTime value={w.last_activity} timeZone="UTC" />
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Building2}
          title="No workspaces found"
          description="Try another search."
        />
      )}
    </div>
  );
}
