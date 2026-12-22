'use client';

import { ArrowDown, ArrowUp, ClipboardCheck, Trash2 } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export interface TemplateRow {
  id: string;
  name: string;
  items: { title: string; required: boolean; offset_days: number | null }[];
}

type Draft = {
  id: string | null;
  name: string;
  items: (TemplateRow['items'][number] & { key: string })[];
};

interface Props {
  templates: TemplateRow[];
  save: (id: string | null, input: unknown) => Promise<ActionResult<{ id: string }>>;
  remove: (id: string) => Promise<ActionResult<unknown>>;
}

const key = () => crypto.randomUUID();

function toDraft(t: TemplateRow | null): Draft {
  return t
    ? { id: t.id, name: t.name, items: t.items.map((i) => ({ ...i, key: key() })) }
    : { id: null, name: '', items: [{ title: '', required: true, offset_days: null, key: key() }] };
}

export function TemplatesEditor({ templates, save, remove }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<TemplateRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const [pending, start] = useTransition();
  const baseId = useId();

  function setItem(k: string, p: Partial<Draft['items'][number]>) {
    setDraft((d) =>
      d ? { ...d, items: d.items.map((i) => (i.key === k ? { ...i, ...p } : i)) } : d,
    );
  }
  function move(index: number, delta: -1 | 1) {
    setDraft((d) => {
      if (!d) return d;
      const to = index + delta;
      if (to < 0 || to >= d.items.length) return d;
      const items = [...d.items];
      const [it] = items.splice(index, 1);
      if (!it) return d;
      items.splice(to, 0, it);
      setAnnounce(`"${it.title || 'Item'}" moved to position ${String(to + 1)}.`);
      return { ...d, items };
    });
  }

  return (
    <section aria-labelledby="templates-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="templates-heading" className="text-lg font-semibold">
            Checklist templates
          </h2>
          <p className="text-base text-fg-secondary">Steps you repeat for every new client.</p>
        </div>
        {draft ? null : (
          <Button
            variant="primary"
            onClick={() => {
              setError(null);
              setDraft(toDraft(null));
            }}
          >
            New template
          </Button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {draft ? (
        <form
          className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border-subtle p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await save(draft.id, {
                name: draft.name,
                items: draft.items.map(({ title, required, offset_days }) => ({
                  title,
                  required,
                  offset_days,
                })),
              });
              if (r.ok) {
                toast.success('Template saved.');
                setDraft(null);
              } else setError(r.error.message);
            });
          }}
        >
          <h3 className="font-medium">{draft.id ? 'Edit template' : 'New template'}</h3>
          {error ? (
            <p role="alert" className="text-base text-danger">
              {error}
            </p>
          ) : null}
          <Field label="Name">
            <Input
              value={draft.name}
              maxLength={200}
              onChange={(e) => {
                setDraft({ ...draft, name: e.target.value });
              }}
            />
          </Field>
          <ol className="flex flex-col gap-3" aria-label="Items">
            {draft.items.map((it, i) => (
              <li
                key={it.key}
                className="grid gap-2 sm:grid-cols-[1fr_8rem_auto_auto] sm:items-end"
              >
                <Field label={`Item ${String(i + 1)}`}>
                  <Input
                    value={it.title}
                    maxLength={300}
                    onChange={(e) => {
                      setItem(it.key, { title: e.target.value });
                    }}
                  />
                </Field>
                <Field label="Due after (days)">
                  <Input
                    type="number"
                    min={0}
                    max={365}
                    value={it.offset_days ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setItem(it.key, { offset_days: v === '' ? null : Math.trunc(Number(v)) });
                    }}
                  />
                </Field>
                <div className="flex h-9 items-center gap-2">
                  <Checkbox
                    id={`${baseId}-${it.key}-req`}
                    checked={it.required}
                    onCheckedChange={(v) => {
                      setItem(it.key, { required: v === true });
                    }}
                  />
                  <label htmlFor={`${baseId}-${it.key}-req`} className="text-base">
                    Required
                  </label>
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => {
                      move(i, -1);
                    }}
                  >
                    <ArrowUp aria-hidden />
                    <span className="sr-only">Move item {i + 1} up</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={i === draft.items.length - 1}
                    onClick={() => {
                      move(i, 1);
                    }}
                  >
                    <ArrowDown aria-hidden />
                    <span className="sr-only">Move item {i + 1} down</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={draft.items.length === 1}
                    onClick={() => {
                      setDraft({ ...draft, items: draft.items.filter((x) => x.key !== it.key) });
                    }}
                  >
                    <Trash2 aria-hidden />
                    <span className="sr-only">Remove item {i + 1}</span>
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                setDraft({
                  ...draft,
                  items: [
                    ...draft.items,
                    { title: '', required: true, offset_days: null, key: key() },
                  ],
                });
              }}
            >
              Add item
            </Button>
            <Button type="submit" variant="primary" loading={pending}>
              Save template
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {templates.length === 0 && !draft ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No templates yet"
          description="Create a checklist once and apply it to every new client."
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{t.name}</span>
                <span className="text-sm text-fg-secondary">
                  {t.items.length} {t.items.length === 1 ? 'item' : 'items'}:{' '}
                  {t.items.map((i) => i.title).join(', ')}
                </span>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setError(null);
                  setDraft(toDraft(t));
                }}
              >
                Edit<span className="sr-only"> {t.name}</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDeleting(t);
                }}
              >
                Delete<span className="sr-only"> {t.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? 'template'}?`}
        description="Checklists already added to clients keep their items."
        confirmLabel="Delete template"
        destructive
        pending={pending}
        onConfirm={() => {
          const t = deleting;
          setDeleting(null);
          if (!t) return;
          start(async () => {
            const r = await remove(t.id);
            if (r.ok) toast.success('Template deleted.');
            else toast.error(r.error.message);
          });
        }}
      />
    </section>
  );
}
