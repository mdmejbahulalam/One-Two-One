import { ScrollText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { requireWorkspace } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Audit log' };

const PAGE = 50;

/** Owner/admin view of the workspace audit trail (RLS: audit_logs_select_admin), newest first. */
export default async function AuditLogPage({
  params,
  searchParams,
}: PageProps<'/app/[ws]/settings/audit-log'>) {
  const { ws } = await params;
  const { before, action } = await searchParams;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  let q = supabase
    .from('audit_logs')
    .select('id, action, actor_id, actor_kind, entity_type, entity_id, created_at')
    .eq('workspace_id', ctx.workspace.id)
    .order('created_at', { ascending: false })
    .limit(PAGE + 1);
  if (typeof before === 'string' && !Number.isNaN(Date.parse(before)))
    q = q.lt('created_at', before);
  if (typeof action === 'string' && /^[a-z_.]{1,80}$/.test(action))
    q = q.like('action', `${action}%`);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data.slice(0, PAGE);
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((v): v is string => !!v))];
  const { data: people } = actorIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', actorIds)
    : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  const base = `/app/${ctx.workspace.slug}/settings/audit-log`;
  const last = rows.at(-1);
  const filters = ['invoice', 'payment', 'member', 'client', 'proposal', 'contract'];
  return (
    <section aria-labelledby="audit-heading" className="flex flex-col gap-4">
      <div>
        <h2 id="audit-heading" className="text-lg font-semibold">
          Audit log
        </h2>
        <p className="text-base text-fg-secondary">
          Sensitive actions in this workspace. Entries cannot be edited or deleted.
        </p>
      </div>
      <nav aria-label="Filter by area" className="flex flex-wrap gap-2 text-sm">
        <Link href={base} aria-current={action ? undefined : 'page'}>
          All
        </Link>
        {filters.map((f) => (
          <Link
            key={f}
            href={`${base}?action=${f}`}
            aria-current={action === f ? 'page' : undefined}
          >
            {f[0]?.toUpperCase()}
            {f.slice(1)}s
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-raised">
          <table className="w-full text-left text-base" data-testid="audit-log">
            <caption className="sr-only">Audit log</caption>
            <thead className="text-sm text-fg-muted">
              <tr>
                <th scope="col" className="p-3 font-medium">
                  When
                </th>
                <th scope="col" className="p-3 font-medium">
                  Who
                </th>
                <th scope="col" className="p-3 font-medium">
                  Action
                </th>
                <th scope="col" className="p-3 font-medium">
                  Record
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border-subtle">
                  <td className="num p-3 whitespace-nowrap">
                    {formatDateTime(r.created_at, ctx.workspace.timezone)}
                  </td>
                  <td className="p-3">
                    {r.actor_id
                      ? (names.get(r.actor_id) ??
                        (r.actor_kind === 'client' ? 'Client' : 'Team member'))
                      : r.actor_kind === 'system'
                        ? 'System'
                        : 'Unknown'}
                  </td>
                  <td className="p-3 font-mono text-sm">{r.action}</td>
                  <td className="p-3 text-sm text-fg-secondary">
                    {r.entity_type ?? '—'}
                    {r.entity_id ? (
                      <span className="font-mono"> {r.entity_id.slice(0, 8)}</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={ScrollText}
          title="Nothing logged yet"
          description="Sensitive actions appear here."
        />
      )}
      {data.length > PAGE && last ? (
        <Button asChild variant="secondary" className="self-start">
          <Link
            href={`${base}?${new URLSearchParams({ before: last.created_at, ...(typeof action === 'string' ? { action } : {}) }).toString()}`}
          >
            Older entries
          </Link>
        </Button>
      ) : null}
    </section>
  );
}
