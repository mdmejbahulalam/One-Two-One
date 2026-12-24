'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { formatMinutes } from '@/lib/time/duration';
import { EntryForm, entryValues } from './entry-form';

export interface EntryItem {
  id: string;
  entryDate: string;
  minutes: number | null;
  note: string | null;
  billable: boolean;
  /** Who logged it (shown on shared lists). */
  who?: string;
  /** What it was logged on (shown on the timesheet). */
  what?: { label: string; href: string };
  canEdit: boolean;
  /** Billed on an invoice: shown as locked. */
  invoiced?: boolean;
}

function EntryRow({
  entry,
  update,
  remove,
}: {
  entry: EntryItem;
  update: (id: string, input: unknown) => Promise<ActionResult<null>>;
  remove: (id: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const label = entry.note ?? entry.what?.label ?? 'time entry';
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2" data-testid="time-entry">
      <span className="num w-16 font-medium">{formatMinutes(entry.minutes ?? 0)}</span>
      <span className="min-w-0 flex-1">
        {entry.what ? (
          <a href={entry.what.href} className="mr-2">
            {entry.what.label}
          </a>
        ) : null}
        <span className="text-fg-secondary">{entry.note ?? ''}</span>
        <span className="block text-sm text-fg-muted">
          {entry.entryDate}
          {entry.who ? ` · ${entry.who}` : ''}
          {entry.billable ? '' : ' · not billable'}
        </span>
      </span>
      {entry.invoiced ? (
        <span
          className="rounded-sm border border-border-subtle px-1.5 py-0.5 text-sm text-fg-secondary"
          title="Billed on an invoice. Void the invoice or release the time to change it."
        >
          Invoiced
        </span>
      ) : null}
      {entry.canEdit && !entry.invoiced ? (
        <span className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Edit ${label}`}
            onClick={() => {
              setEditing(true);
            }}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Delete ${label}`}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete
          </Button>
          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogContent title="Edit time">
              <EntryForm
                idPrefix={`edit-${entry.id}`}
                initial={entryValues(entry)}
                submitLabel="Save"
                save={(input) => update(entry.id, input)}
                onSaved={() => {
                  setEditing(false);
                }}
              />
            </DialogContent>
          </Dialog>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title="Delete this time entry?"
            description={`${formatMinutes(entry.minutes ?? 0)} on ${entry.entryDate} is removed.`}
            confirmLabel="Delete entry"
            destructive
            pending={pending}
            onConfirm={() => {
              start(async () => {
                const r = await remove(entry.id);
                if (r.ok) {
                  setConfirming(false);
                  router.refresh();
                } else toast.error(r.error.message);
              });
            }}
          />
        </span>
      ) : null}
    </li>
  );
}

export function EntryList({
  entries,
  update,
  remove,
  empty,
}: {
  entries: EntryItem[];
  update: (id: string, input: unknown) => Promise<ActionResult<null>>;
  remove: (id: string) => Promise<ActionResult<null>>;
  empty: string;
}) {
  if (!entries.length) return <p className="text-base text-fg-secondary">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-border-subtle">
      {entries.map((e) => (
        <EntryRow key={e.id} entry={e} update={update} remove={remove} />
      ))}
    </ul>
  );
}
