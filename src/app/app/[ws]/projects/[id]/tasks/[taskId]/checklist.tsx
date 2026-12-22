'use client';

import { Plus, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ChecklistItem } from '@/features/delivery/queries';
import type { ActionResult } from '@/lib/errors';

/** Saves on every change; reverts and shows the error if the save fails. */
export function Checklist({
  initial,
  save,
}: {
  initial: ChecklistItem[];
  save: (items: unknown) => Promise<ActionResult<null>>;
}) {
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState('');
  const [, start] = useTransition();
  const commit = (next: ChecklistItem[]) => {
    const prev = items;
    setItems(next);
    start(async () => {
      const r = await save(next);
      if (!r.ok) {
        setItems(prev);
        toast.error(r.error.message);
      }
    });
  };
  const done = items.filter((i) => i.done).length;
  return (
    <section aria-labelledby="checklist-heading" className="flex flex-col gap-2">
      <h2 id="checklist-heading" className="text-lg font-semibold">
        Checklist{' '}
        <span className="num text-sm font-normal text-fg-muted">
          {done}/{items.length}
        </span>
      </h2>
      <ul className="flex flex-col gap-1">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3">
            <label className="flex flex-1 items-center gap-3 text-base">
              <Checkbox
                checked={i.done}
                onCheckedChange={(c) => {
                  commit(items.map((x) => (x.id === i.id ? { ...x, done: c === true } : x)));
                }}
              />
              <span className={i.done ? 'text-fg-muted line-through' : undefined}>{i.title}</span>
            </label>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${i.title}`}
              onClick={() => {
                commit(items.filter((x) => x.id !== i.id));
              }}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          commit([...items, { id: crypto.randomUUID(), title: title.trim(), done: false }]);
          setTitle('');
        }}
      >
        <Input
          aria-label="New checklist item"
          placeholder="Add an item"
          value={title}
          maxLength={300}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        <Button type="submit" size="sm">
          <Plus aria-hidden /> Add
        </Button>
      </form>
    </section>
  );
}
