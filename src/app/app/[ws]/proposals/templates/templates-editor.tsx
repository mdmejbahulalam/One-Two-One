'use client';

import { FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ItemsEditor, type DraftItem } from '@/components/sales/items-editor';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { SECTIONS, type SectionKey } from '@/lib/validation/sales';

interface Values extends Record<SectionKey, string> {
  revision_limit: string;
  items: Omit<DraftItem, 'key'>[];
}
export interface TemplateRow {
  id: string;
  name: string;
  values: Values;
}
interface Draft {
  id: string | null;
  name: string;
  values: Omit<Values, 'items'>;
  items: DraftItem[];
}

const blank: Values = {
  summary_md: 'Proposal for {{client.name}} from {{workspace.name}}, {{today}}.',
  scope_md: '',
  exclusions_md: '',
  timeline_md: '',
  terms_md: '',
  revision_limit: '2',
  items: [],
};

export function ProposalTemplatesEditor({
  templates,
  currency,
  save,
  remove,
}: {
  templates: TemplateRow[];
  currency: string;
  save: (id: string | null, input: unknown) => Promise<ActionResult<{ id: string }>>;
  remove: (id: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<TemplateRow | null>(null);
  const [result, setResult] = useState<ActionResult<unknown> | null>(null);
  const [pending, start] = useTransition();
  const errors = result && !result.ok ? result.error.fieldErrors : undefined;

  const open = (t: TemplateRow | null) => {
    const v = t?.values ?? blank;
    const { items, ...rest } = v;
    setResult(null);
    setDraft({
      id: t?.id ?? null,
      name: t?.name ?? '',
      values: rest,
      items: items.map((i) => ({ ...i, key: crypto.randomUUID() })),
    });
  };

  if (draft) {
    return (
      <form
        className="flex max-w-4xl flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await save(draft.id, {
              name: draft.name,
              ...draft.values,
              items: draft.items.map(({ key: _key, ...rest }) => rest),
            });
            setResult(r);
            if (r.ok) {
              toast.success('Template saved.');
              setDraft(null);
              router.refresh();
            }
          });
        }}
      >
        <h2 className="text-lg font-semibold">{draft.id ? 'Edit template' : 'New template'}</h2>
        {result && !result.ok ? (
          <p role="alert" className="text-base text-danger">
            {result.error.message}
          </p>
        ) : null}
        <Field label="Template name" errors={errors?.name}>
          <Input
            value={draft.name}
            maxLength={200}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
            }}
          />
        </Field>
        {SECTIONS.map(({ key, label }) => (
          <Field key={key} label={label} errors={errors?.[key]}>
            <Textarea
              rows={4}
              value={draft.values[key]}
              onChange={(e) => {
                setDraft({ ...draft, values: { ...draft.values, [key]: e.target.value } });
              }}
            />
          </Field>
        ))}
        <Field label="Revision rounds included" errors={errors?.revision_limit}>
          <Input
            type="number"
            min={0}
            max={50}
            className="max-w-32"
            value={draft.values.revision_limit}
            onChange={(e) => {
              setDraft({ ...draft, values: { ...draft.values, revision_limit: e.target.value } });
            }}
          />
        </Field>
        <ItemsEditor
          items={draft.items}
          onChange={(items) => {
            setDraft({ ...draft, items });
          }}
          currency={currency}
          errors={errors}
        />
        <div className="flex gap-2">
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
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Button
          variant="primary"
          onClick={() => {
            open(null);
          }}
        >
          New template
        </Button>
      </div>
      {templates.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="font-medium">{t.name}</span>
              <span className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    open(t);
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
          icon={FileText}
          title="No templates yet"
          description="Save the sections and fees you send most often."
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title={`Delete "${deleting?.name ?? ''}"?`}
        description="Proposals already created from it are not changed."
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
