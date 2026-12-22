'use client';

import { Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, dataTableColumnHelper } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  type ClientFilters,
} from '@/lib/validation/clients';

export interface ClientRow {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  status: (typeof CLIENT_STATUSES)[number];
  renewalDate: string | null;
  monthlyValueMinor: number;
  currency: string;
  decisionMaker: string | null;
  tags: { id: string; name: string }[];
  assignees: { id: string; name: string }[];
}

interface Props {
  slug: string;
  rows: ClientRow[];
  filters: ClientFilters;
  tags: { id: string; name: string }[];
  members: { id: string; name: string }[];
  canCreate: boolean;
  actions: {
    setStatus: (ids: string[], status: string) => Promise<ActionResult<{ updated: number }>>;
    addTag: (ids: string[], tag: string) => Promise<ActionResult<{ tagged: number }>>;
  };
}

const ALL = '_all';
const col = dataTableColumnHelper<ClientRow>();
const statusOptions = CLIENT_STATUSES.map((s) => ({ value: s, label: CLIENT_STATUS_LABELS[s] }));

function BulkActions({
  ids,
  clear,
  actions,
}: {
  ids: string[];
  clear: () => void;
  actions: Props['actions'];
}) {
  const [pending, start] = useTransition();
  const [tag, setTag] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Change status of selected clients"
        placeholder="Set status…"
        options={statusOptions}
        disabled={pending}
        value=""
        onValueChange={(status) => {
          start(async () => {
            const r = await actions.setStatus(ids, status);
            if (r.ok) {
              toast.success(`Updated ${String(r.data.updated)} clients.`);
              clear();
            } else toast.error(r.error.message);
          });
        }}
        className="w-40"
      />
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!tag.trim()) return;
          start(async () => {
            const r = await actions.addTag(ids, tag);
            if (r.ok) {
              toast.success(`Tagged ${String(r.data.tagged)} clients.`);
              setTag('');
              clear();
            } else toast.error(r.error.message);
          });
        }}
      >
        <Input
          aria-label="Tag to add to selected clients"
          placeholder="Add tag…"
          value={tag}
          maxLength={50}
          onChange={(e) => {
            setTag(e.target.value);
          }}
          className="h-8 w-32"
        />
        <Button type="submit" size="sm" variant="secondary" loading={pending}>
          Add tag
        </Button>
      </form>
    </div>
  );
}

export function ClientsTable({ slug, rows, filters, tags, members, canCreate, actions }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [search, setSearch] = useState(filters.q ?? '');
  const [navigating, startNav] = useTransition();

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    startNav(() => {
      router.replace(`${pathname}${next.size ? `?${next.toString()}` : ''}`);
    });
  }

  const columns = [
    col.accessor('name', {
      header: 'Client',
      cell: (c) => (
        <Link href={`/app/${slug}/clients/${c.row.original.id}`} className="font-medium">
          {c.getValue()}
        </Link>
      ),
    }),
    col.accessor('status', {
      header: 'Status',
      cell: (c) => <StatusBadge status={c.getValue()} label={CLIENT_STATUS_LABELS[c.getValue()]} />,
    }),
    col.accessor('decisionMaker', { header: 'Decision maker', cell: (c) => c.getValue() ?? '—' }),
    col.accessor('monthlyValueMinor', {
      header: 'MRR',
      cell: (c) => <Money amountMinor={c.getValue()} currency={c.row.original.currency} />,
    }),
    col.accessor('renewalDate', { header: 'Renewal', cell: (c) => c.getValue() ?? '—' }),
    col.accessor((r) => r.assignees.map((a) => a.name).join(', '), {
      id: 'assignees',
      header: 'Assignees',
      cell: (c) => c.getValue() || '—',
    }),
    col.accessor((r) => r.tags.map((t) => t.name).join(' '), {
      id: 'tags',
      header: 'Tags',
      enableSorting: false,
      cell: (c) => (
        <div className="flex flex-wrap gap-1">
          {c.row.original.tags.map((t) => (
            <Badge key={t.id}>{t.name}</Badge>
          ))}
        </div>
      ),
    }),
    col.accessor('industry', { header: 'Industry', cell: (c) => c.getValue() ?? '—' }),
    col.accessor('website', { header: 'Website', cell: (c) => c.getValue() ?? '—' }),
  ];

  const filtered = Boolean(
    filters.q || filters.status || filters.tag || filters.assignee || filters.renewal,
  );

  return (
    <div className="flex flex-col gap-3" aria-busy={navigating}>
      <form
        role="search"
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setParam('q', search.trim() || undefined);
        }}
      >
        <Input
          type="search"
          aria-label="Search clients"
          placeholder="Search name, website, industry…"
          value={search}
          maxLength={100}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          className="w-64"
        />
        <Button type="submit" variant="secondary" size="sm">
          Search
        </Button>
        <Select
          aria-label="Filter by status"
          className="w-36"
          value={filters.status ?? ALL}
          onValueChange={(v) => {
            setParam('status', v);
          }}
          options={[{ value: ALL, label: 'Any status' }, ...statusOptions]}
        />
        <Select
          aria-label="Filter by tag"
          className="w-36"
          value={filters.tag ?? ALL}
          onValueChange={(v) => {
            setParam('tag', v);
          }}
          options={[
            { value: ALL, label: 'Any tag' },
            ...tags.map((t) => ({ value: t.id, label: t.name })),
          ]}
        />
        <Select
          aria-label="Filter by assignee"
          className="w-40"
          value={filters.assignee ?? ALL}
          onValueChange={(v) => {
            setParam('assignee', v);
          }}
          options={[
            { value: ALL, label: 'Anyone' },
            ...members.map((m) => ({ value: m.id, label: m.name })),
          ]}
        />
        <Select
          aria-label="Filter by renewal date"
          className="w-44"
          value={filters.renewal ? String(filters.renewal) : ALL}
          onValueChange={(v) => {
            setParam('renewal', v);
          }}
          options={[
            { value: ALL, label: 'Any renewal date' },
            { value: '30', label: 'Renews in 30 days' },
            { value: '60', label: 'Renews in 60 days' },
            { value: '90', label: 'Renews in 90 days' },
          ]}
        />
        {filtered ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('');
              startNav(() => {
                router.replace(pathname);
              });
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </form>
      <DataTable
        label="Clients"
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        selectable
        hideFilter
        storageKey={`clients-columns:${slug}`}
        bulkActions={(ids, clear) => <BulkActions ids={ids} clear={clear} actions={actions} />}
        empty={
          <EmptyState
            icon={Users}
            title={filtered ? 'No clients match these filters' : 'No clients yet'}
            description={
              filtered
                ? 'Try another search or clear the filters.'
                : canCreate
                  ? 'Add your first client or import a CSV.'
                  : 'Clients you are assigned to will appear here.'
            }
            action={
              canCreate && !filtered ? (
                <Button asChild variant="primary">
                  <Link href={`/app/${slug}/clients/new`}>New client</Link>
                </Button>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}
