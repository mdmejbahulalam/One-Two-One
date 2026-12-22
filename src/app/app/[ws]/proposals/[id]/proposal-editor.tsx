'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ProposalDocument } from '@/components/sales/proposal-document';
import { ItemsEditor, newItem, type DraftItem } from '@/components/sales/items-editor';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { lineAmount } from '@/lib/proposals/totals';
import { toMinorUnits } from '@/lib/money';
import { SECTIONS, type SectionKey } from '@/lib/validation/sales';

export interface EditorValues extends Record<SectionKey, string> {
  title: string;
  revision_limit: string;
  valid_until: string;
  project_template_id: string;
  client_status_on_accept: string;
  items: Omit<DraftItem, 'key'>[];
}

export function ProposalEditor({
  initial,
  currency,
  isAdmin,
  projectTemplates,
  save,
}: {
  initial: EditorValues;
  currency: string;
  isAdmin: boolean;
  projectTemplates: SelectOption[];
  save: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [items, setItems] = useState<DraftItem[]>(() =>
    initial.items.length
      ? initial.items.map((i) => ({ ...i, key: crypto.randomUUID() }))
      : [newItem()],
  );
  const [result, setResult] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = result && !result.ok ? result.error.fieldErrors : undefined;
  const set = <K extends keyof EditorValues>(k: K, v: EditorValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
  };

  const previewItems = items.flatMap((i) => {
    try {
      const unit = toMinorUnits(i.unit_price || '0', currency);
      return [{ ...i, unit_price_minor: unit, amount_minor: lineAmount(i.quantity, unit) }];
    } catch {
      return [];
    }
  });

  return (
    <form
      className="flex max-w-4xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save({
            ...values,
            items: items
              .filter((i) => i.description.trim() || i.unit_price.trim())
              .map(({ key: _key, ...rest }) => rest),
          });
          setResult(r);
          if (r.ok) {
            toast.success('Draft saved.');
            router.refresh();
          }
        });
      }}
    >
      {result && !result.ok ? (
        <p
          role="alert"
          className="rounded-sm border border-danger-solid/40 bg-danger-bg px-3 py-2 text-base text-danger"
        >
          {result.error.message}
        </p>
      ) : null}
      <Field label="Title" errors={errors?.title}>
        <Input
          value={values.title}
          maxLength={300}
          onChange={(e) => {
            set('title', e.target.value);
          }}
        />
      </Field>

      <Tabs defaultValue="write" className="flex flex-col gap-4">
        <TabsList aria-label="Proposal editor">
          <TabsTrigger value="write">Write</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="write" className="flex flex-col gap-4">
          <p className="text-sm text-fg-secondary">
            Markdown: # heading, - bullet, 1. numbered, **bold**, *italic*.
          </p>
          {SECTIONS.map(({ key, label }) => (
            <Field key={key} label={label} errors={errors?.[key]}>
              <Textarea
                rows={key === 'scope_md' || key === 'terms_md' ? 8 : 4}
                value={values[key]}
                maxLength={20_000}
                onChange={(e) => {
                  set(key, e.target.value);
                }}
              />
            </Field>
          ))}
        </TabsContent>
        <TabsContent value="preview">
          <div className="rounded-lg border border-border-subtle bg-raised p-6">
            <ProposalDocument
              sections={values}
              revisionLimit={Number(values.revision_limit) || 0}
              items={previewItems}
              currency={currency}
            />
          </div>
        </TabsContent>
      </Tabs>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Revision rounds included" errors={errors?.revision_limit}>
          <Input
            type="number"
            min={0}
            max={50}
            value={values.revision_limit}
            onChange={(e) => {
              set('revision_limit', e.target.value);
            }}
          />
        </Field>
        <Field
          label="Valid until"
          hint="Optional. The client cannot accept after this date."
          errors={errors?.valid_until}
        >
          <DatePicker
            value={values.valid_until}
            onChange={(e) => {
              set('valid_until', e.target.value);
            }}
          />
        </Field>
      </div>

      <ItemsEditor items={items} onChange={setItems} currency={currency} errors={errors} />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">When the client accepts</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Create a project from" hint={isAdmin ? undefined : 'Optional.'}>
            <Select
              value={values.project_template_id || 'none'}
              options={[{ value: 'none', label: 'Do not create a project' }, ...projectTemplates]}
              onValueChange={(v) => {
                set('project_template_id', v === 'none' ? '' : v);
              }}
            />
          </Field>
          <Field label="Move the client to">
            <Select
              value={values.client_status_on_accept || 'none'}
              options={[
                { value: 'none', label: 'Keep the current status' },
                { value: 'onboarding', label: 'Onboarding' },
                { value: 'active', label: 'Active' },
              ]}
              onValueChange={(v) => {
                set('client_status_on_accept', v === 'none' ? '' : v);
              }}
            />
          </Field>
        </div>
      </fieldset>

      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Save draft
        </Button>
      </div>
    </form>
  );
}
