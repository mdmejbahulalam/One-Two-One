import { Users } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Users' };

export default async function AdminUsersPage({ searchParams }: PageProps<'/admin/users'>) {
  const { q } = await searchParams;
  const search = typeof q === 'string' ? q.slice(0, 100) : '';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_users', { p_search: search, p_limit: 200 });
  if (error) throw new Error('Could not load users.');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Users</h1>
      <form role="search" className="flex max-w-md gap-2">
        <Input
          name="q"
          defaultValue={search}
          aria-label="Search users"
          placeholder="Email or name"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {data.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle">
          {data.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center gap-3 p-3"
              data-testid="admin-user"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{u.email}</span>
                <span className="text-sm text-fg-secondary">
                  {u.full_name ? `${u.full_name} · ` : ''}joined{' '}
                  <RelativeTime value={u.created_at} timeZone="UTC" />
                  {' · '}
                  {u.last_sign_in_at ? (
                    <>
                      signed in <RelativeTime value={u.last_sign_in_at} timeZone="UTC" />
                    </>
                  ) : (
                    'never signed in'
                  )}
                </span>
              </span>
              <span className="text-sm">
                {String(u.workspaces)} workspaces · {String(u.portal_clients)} portals
              </span>
              <Badge tone={u.mfa ? 'success' : 'neutral'}>
                {u.mfa ? 'Two-factor on' : 'No two-factor'}
              </Badge>
              {u.platform_admin ? <Badge tone="info">Platform admin</Badge> : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Users} title="No users found" description="Try another search." />
      )}
    </div>
  );
}
