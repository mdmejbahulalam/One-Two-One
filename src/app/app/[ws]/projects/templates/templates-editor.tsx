'use client';

import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { formatDueDate } from '@/lib/dates';
import type { ActionResult } from '@/lib/errors';
import {
  projectTemplateBodySchema,
  scheduleTemplate,
  type ProjectTemplateBody,
} from '@/lib/projects/schedule';

interface Row {
  id: string;
  name: string;
  description: string;
  body: ProjectTemplateBody;
}
interface DraftTask {
  key: string;
  title: string;
  offset: string;
}
interface DraftMilestone {
  key: string;
  title: string;
  offset: string;
  tasks: DraftTask[];
}
interface Draft {
  id: string | null;
  name: string;
  description: string;
  milestones: DraftMilestone[];
}

const key = () => crypto.randomUUID();
const toDraft = (r: Row | null): Draft => ({
  id: r?.id ?? null,
  name: r?.name ?? '',
  description: r?.description ?? '',
  milestones: (r?.body.milestones ?? []).map((m) => ({
    key: key(),
    title: m.title,
    offset: String(m.offset_days),
    tasks: m.tasks.map((t) => ({ key: key(), title: t.title, offset: String(t.offset_days) })),
  })),
});
const toBody = (d: Draft) => ({
  milestones: d.milestones.map((m) => ({
    title: m.title,
    offset_days: Number(m.offset),
    tasks: m.tasks.map((t) => ({ title: t.title, offset_days: Number(t.offset) })),
  })),
});

export function ProjectTemplatesEditor({
  templates,
  today,
  save,
  remove,
}: {
  templates: Row[];
  today: string;
  save: (id: string | null, input: unknown) => Promise<ActionResult<{ id: string }>>;
  remove: (id: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (draft) {
    const parsed = projectTemplateBodySchema.safeParse(toBody(draft));
    const preview = parsed.success ? scheduleTemplate(parsed.data, today) : null;
    const setM = (k: string, patch: Partial<DraftMilestone>) => {
      setDraft({
        ...draft,
        milestones: draft.milestones.map((m) => (m.key === k ? { ...m, ...patch } : m)),
      });
    };
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await save(draft.id, {
                name: draft.name,
                description: draft.description,
                body: toBody(draft),
              });
              if (r.ok) {
                toast.success('Template saved.');
                setDraft(null);
                router.refresh();
              } else setError(r.error.message);
            });
          }}
        >
          <h2 className="text-lg font-semibold">{draft.id ? 'Edit template' : 'New template'}</h2>
          {error ? (
            <p role="alert" className="text-base text-danger">
              {error}
            </p>
          ) : null}
          <Field label="Template name">
            <Input
              value={draft.name}
              maxLength={200}
              onChange={(e) => {
                setDraft({ ...draft, name: e.target.value });
              }}
            />
          </Field>
          <Field label="Description">
            <Input
              value={draft.description}
              maxLength={2000}
              onChange={(e) => {
                setDraft({ ...draft, description: e.target.value });
              }}
            />
          </Field>
          {draft.milestones.map((m, mi) => (
            <fieldset
              key={m.key}
              className="flex flex-col gap-2 rounded-lg border border-border-subtle p-3"
            >
              <legend className="px-1 text-sm text-fg-muted">Milestone {mi + 1}</legend>
              <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
                <Field label="Milestone title">
                  <Input
                    value={m.title}
                    onChange={(e) => {
                      setM(m.key, { title: e.target.value });
                    }}
                  />
                </Field>
                <Field label="Due (day)">
                  <Input
                    type="number"
                    min={0}
                    max={3650}
                    value={m.offset}
                    onChange={(e) => {
                      setM(m.key, { offset: e.target.value });
                    }}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove milestone ${String(mi + 1)}`}
                  onClick={() => {
                    setDraft({
                      ...draft,
                      milestones: draft.milestones.filter((x) => x.key !== m.key),
                    });
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <ul className="flex flex-col gap-2 pl-4">
                {m.tasks.map((t, ti) => (
                  <li key={t.key} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
                    <Field label={`Task ${String(ti + 1)}`}>
                      <Input
                        value={t.title}
                        onChange={(e) => {
                          setM(m.key, {
                            tasks: m.tasks.map((x) =>
                              x.key === t.key ? { ...x, title: e.target.value } : x,
                            ),
                          });
                        }}
                      />
                    </Field>
                    <Field label="Due (day)">
                      <Input
                        type="number"
                        min={0}
                        max={3650}
                        value={t.offset}
                        onChange={(e) => {
                          setM(m.key, {
                            tasks: m.tasks.map((x) =>
                              x.key === t.key ? { ...x, offset: e.target.value } : x,
                            ),
                          });
                        }}
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove task ${String(ti + 1)} of milestone ${String(mi + 1)}`}
                      onClick={() => {
                        setM(m.key, { tasks: m.tasks.filter((x) => x.key !== t.key) });
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
              <div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setM(m.key, {
                      tasks: [...m.tasks, { key: key(), title: '', offset: m.offset }],
                    });
                  }}
                >
                  <Plus aria-hidden /> Add task
                </Button>
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                setDraft({
                  ...draft,
                  milestones: [
                    ...draft.milestones,
                    { key: key(), title: '', offset: '14', tasks: [] },
                  ],
                });
              }}
            >
              <Plus aria-hidden /> Add milestone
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
        <aside
          aria-label="Schedule preview"
          className="flex flex-col gap-2 rounded-lg border border-border-subtle p-3 text-sm"
        >
          <h3 className="font-medium">If started today</h3>
          {preview ? (
            <>
              {preview.milestones.map((m, i) => (
                <div key={i}>
                  <p className="font-medium">
                    {m.title || 'Untitled'} · {formatDueDate(m.due)}
                  </p>
                  <ul className="pl-3 text-fg-secondary">
                    {m.tasks.map((t, j) => (
                      <li key={j}>
                        {t.title || 'Untitled'} · {formatDueDate(t.due)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="text-fg-muted">Ends {formatDueDate(preview.end)}</p>
            </>
          ) : (
            <p className="text-fg-secondary">
              {parsed.error?.issues[0]?.message ?? 'Fill in titles and days.'}
            </p>
          )}
        </aside>
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Button
          variant="primary"
          onClick={() => {
            setError(null);
            setDraft(toDraft(null));
          }}
        >
          New template
        </Button>
      </div>
      {templates.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="flex flex-col">
                <span className="font-medium">{t.name}</span>
                <span className="text-sm text-fg-secondary">
                  {t.body.milestones.length} milestones ·{' '}
                  {t.body.milestones.reduce((n, m) => n + m.tasks.length, 0)} tasks
                </span>
              </span>
              <span className="flex gap-2">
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
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="No templates yet"
          description="Save the milestones and tasks you repeat for every client."
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title={`Delete "${deleting?.name ?? ''}"?`}
        description="Projects already created from it are not changed."
        confirmLabel="Delete template"
        destructive
        pending={pending}
        onConfirm={() => {
          const t = deleting;
          if (!t) return;
          start(async () => {
            const r = await remove(t.id);
            if (r.ok) {
              toast.success('Template deleted.');
              setDeleting(null);
              router.refresh();
            } else toast.error(r.error.message);
          });
        }}
      />
    </section>
  );
}
