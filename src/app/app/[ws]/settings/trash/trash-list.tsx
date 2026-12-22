'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { RelativeTime } from '@/components/ui/relative-time';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function TrashList({
  rows,
  timeZone,
  restore,
}: {
  rows: { id: string; name: string; deletedAt: string; daysLeft: number }[];
  timeZone: string;
  restore: (clientId: string) => Promise<ActionResult<unknown>>;
}) {
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{r.name}</span>
            <span className="text-sm text-fg-secondary">
              Removed <RelativeTime value={r.deletedAt} timeZone={timeZone} /> · {r.daysLeft}{' '}
              {r.daysLeft === 1 ? 'day' : 'days'} left
            </span>
          </div>
          <Button
            size="sm"
            disabled={pending}
            onClick={() => {
              start(async () => {
                const res = await restore(r.id);
                if (res.ok) toast.success(`${r.name} restored.`);
                else toast.error(res.error.message);
              });
            }}
          >
            Restore<span className="sr-only"> {r.name}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
