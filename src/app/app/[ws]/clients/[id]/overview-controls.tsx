'use client';

import { X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

type Result<T = unknown> = Promise<ActionResult<T>>;

export function TagsEditor({
  tags,
  add,
  remove,
}: {
  tags: { id: string; name: string }[];
  add: (name: string) => Result;
  remove: (tagId: string) => Result;
}) {
  const [name, setName] = useState('');
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="tags-heading" className="flex flex-col gap-2">
      <h2 id="tags-heading" className="text-lg font-semibold">
        Tags
      </h2>
      <ul className="flex flex-wrap gap-1">
        {tags.length === 0 ? <li className="text-base text-fg-secondary">No tags yet.</li> : null}
        {tags.map((t) => (
          <li key={t.id}>
            <Badge>
              {t.name}
              <button
                type="button"
                className="ml-1 rounded-sm hover:text-fg"
                disabled={pending}
                onClick={() => {
                  start(async () => {
                    const r = await remove(t.id);
                    if (!r.ok) toast.error(r.error.message);
                  });
                }}
              >
                <X className="size-3" aria-hidden />
                <span className="sr-only">Remove tag {t.name}</span>
              </button>
            </Badge>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          start(async () => {
            const r = await add(name);
            if (r.ok) setName('');
            else toast.error(r.error.message);
          });
        }}
      >
        <Input
          aria-label="New tag"
          placeholder="Add a tag"
          maxLength={50}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <Button type="submit" variant="secondary" loading={pending}>
          Add
        </Button>
      </form>
    </section>
  );
}

export function AssigneesEditor({
  members,
  selected,
  save,
}: {
  members: { id: string; name: string }[];
  selected: string[];
  save: (ids: string[]) => Result;
}) {
  const [chosen, setChosen] = useState(() => new Set(selected));
  const [pending, start] = useTransition();
  const changed = chosen.size !== selected.length || selected.some((id) => !chosen.has(id));
  return (
    <section aria-labelledby="assignees-heading" className="flex flex-col gap-2">
      <h2 id="assignees-heading" className="text-lg font-semibold">
        Assigned team
      </h2>
      <p className="text-sm text-fg-secondary">
        Members see only the clients they are assigned to.
      </p>
      <ul className="flex flex-col gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <Checkbox
              id={`assignee-${m.id}`}
              checked={chosen.has(m.id)}
              onCheckedChange={(v) => {
                setChosen((prev) => {
                  const next = new Set(prev);
                  if (v === true) next.add(m.id);
                  else next.delete(m.id);
                  return next;
                });
              }}
            />
            <label htmlFor={`assignee-${m.id}`} className="text-base">
              {m.name}
            </label>
          </li>
        ))}
      </ul>
      <div>
        <Button
          variant="secondary"
          disabled={!changed}
          loading={pending}
          onClick={() => {
            start(async () => {
              const r = await save([...chosen]);
              if (r.ok) toast.success('Assignees saved.');
              else toast.error(r.error.message);
            });
          }}
        >
          Save assignees
        </Button>
      </div>
    </section>
  );
}

export function TrashClientButton({ name, trash }: { name: string; trash: () => Result }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="danger-heading" className="flex flex-col gap-2">
      <h2 id="danger-heading" className="text-lg font-semibold">
        Remove client
      </h2>
      <p className="text-sm text-fg-secondary">
        Moves the client to Trash. You can restore it from Settings → Trash for 30 days.
      </p>
      <div>
        <Button
          variant="danger"
          onClick={() => {
            setOpen(true);
          }}
        >
          Move to Trash
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Move ${name} to Trash?`}
        description="Its portal stops working and it disappears from lists. You can restore it within 30 days."
        confirmLabel="Move to Trash"
        destructive
        pending={pending}
        onConfirm={() => {
          start(async () => {
            const r = await trash();
            if (!r.ok) toast.error(r.error.message);
          });
        }}
      />
    </section>
  );
}
