'use client';

import { ClipboardCheck, FileQuestion, FileText } from 'lucide-react';
import { useActionState, useRef, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { FormState } from '@/lib/actions';
import type { ActionResult } from '@/lib/errors';

type Result = Promise<ActionResult<unknown>>;

// ---------- Responses ----------

export interface ResponseRow {
  id: string;
  status: 'draft' | 'submitted';
  formName: string;
  contactName: string | null;
  submittedAt: string | null;
  updatedAt: string;
  answers: Record<string, unknown>;
  fields: { id: string; label: string; type: string }[];
}

function AnswerValue({
  value,
  type,
  files,
}: {
  value: unknown;
  type: string;
  files: Map<string, string>;
}) {
  if (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return <span className="text-fg-muted">No answer</span>;
  }
  if (type === 'checkbox') return <>{value === true ? 'Yes' : 'No'}</>;
  if (type === 'file_upload' && Array.isArray(value)) {
    return (
      <ul>
        {value.map((id) => (
          <li key={String(id)}>
            <a href={`/api/files/${String(id)}`}>{files.get(String(id)) ?? 'File'}</a>
          </li>
        ))}
      </ul>
    );
  }
  if (Array.isArray(value)) return <>{value.map(String).join(', ')}</>;
  if (typeof value === 'string' || typeof value === 'number') {
    return <span className="whitespace-pre-wrap">{String(value)}</span>;
  }
  return <>{JSON.stringify(value)}</>;
}

export function ResponsesPanel({
  timeZone,
  responses,
  files,
}: {
  timeZone: string;
  responses: ResponseRow[];
  files: { id: string; name: string }[];
}) {
  const fileNames = new Map(files.map((f) => [f.id, f.name]));
  return (
    <section aria-labelledby="forms-heading" className="flex flex-col gap-3">
      <h2 id="forms-heading" className="text-lg font-semibold">
        Intake forms
      </h2>
      {responses.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No intake sent yet"
          description="Send a form to a contact from the Contacts tab."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {responses.map((r) => (
            <li key={r.id} className="rounded-lg border border-border-subtle">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-3">
                  <span className="font-medium">{r.formName}</span>
                  <StatusBadge
                    status={r.status}
                    label={r.status === 'submitted' ? 'Submitted' : 'In progress'}
                  />
                  <span className="text-sm text-fg-secondary">
                    {r.contactName ? `${r.contactName} · ` : ''}
                    {r.submittedAt ? 'submitted ' : 'last saved '}
                    <RelativeTime value={r.submittedAt ?? r.updatedAt} timeZone={timeZone} />
                  </span>
                </summary>
                <dl className="flex flex-col gap-3 border-t border-border-subtle p-3">
                  {r.fields
                    .filter((f) => f.type !== 'section_header')
                    .map((f) => (
                      <div key={f.id}>
                        <dt className="text-sm text-fg-muted">{f.label}</dt>
                        <dd>
                          <AnswerValue value={r.answers[f.id]} type={f.type} files={fileNames} />
                        </dd>
                      </div>
                    ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Checklists ----------

export interface ChecklistRow {
  id: string;
  name: string;
  items: {
    id: string;
    title: string;
    required: boolean;
    done: boolean;
    ownerId: string | null;
    dueDate: string | null;
  }[];
}

const NOBODY = '_none';

export function ChecklistsPanel({
  members,
  templates,
  checklists,
  apply,
  update,
}: {
  members: { id: string; name: string }[];
  templates: { id: string; name: string }[];
  checklists: ChecklistRow[];
  apply: (templateId: string) => Result;
  update: (
    itemId: string,
    patch: { done?: boolean; owner_id?: string | null; due_date?: string | null },
  ) => Result;
}) {
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [pending, start] = useTransition();
  function run(p: () => Result, success?: string) {
    start(async () => {
      const r = await p();
      if (!r.ok) toast.error(r.error.message);
      else if (success) toast.success(success);
    });
  }
  return (
    <section aria-labelledby="checklists-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="checklists-heading" className="text-lg font-semibold">
          Checklists
        </h2>
        {templates.length > 0 ? (
          <div className="flex items-end gap-2">
            <Select
              aria-label="Checklist template"
              value={templateId}
              onValueChange={setTemplateId}
              options={templates.map((t) => ({ value: t.id, label: t.name }))}
              className="w-56"
            />
            <Button
              variant="secondary"
              loading={pending}
              disabled={!templateId}
              onClick={() => {
                run(() => apply(templateId), 'Checklist added.');
              }}
            >
              Apply template
            </Button>
          </div>
        ) : null}
      </div>
      {checklists.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No checklist yet"
          description={
            templates.length
              ? 'Apply a template to track onboarding steps.'
              : 'Create a checklist template under Onboarding → Checklists.'
          }
        />
      ) : (
        checklists.map((c) => (
          <div key={c.id} className="rounded-lg border border-border-subtle">
            <h3 className="border-b border-border-subtle p-3 font-medium">{c.name}</h3>
            <ul className="divide-y divide-border-subtle">
              {c.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 p-3">
                  <Checkbox
                    id={`item-${i.id}`}
                    checked={i.done}
                    disabled={pending}
                    onCheckedChange={(v) => {
                      run(() => update(i.id, { done: v === true }));
                    }}
                  />
                  <label
                    htmlFor={`item-${i.id}`}
                    className={`min-w-0 flex-1 text-base ${i.done ? 'text-fg-muted line-through' : ''}`}
                  >
                    {i.title}
                    {i.required ? null : (
                      <span className="ml-2 text-sm text-fg-muted">(optional)</span>
                    )}
                  </label>
                  <Select
                    aria-label={`Owner of ${i.title}`}
                    className="w-40"
                    value={i.ownerId ?? NOBODY}
                    onValueChange={(v) => {
                      run(() => update(i.id, { owner_id: v === NOBODY ? null : v }));
                    }}
                    options={[
                      { value: NOBODY, label: 'No owner' },
                      ...members.map((m) => ({ value: m.id, label: m.name })),
                    ]}
                  />
                  <DatePicker
                    aria-label={`Due date of ${i.title}`}
                    className="w-40"
                    defaultValue={i.dueDate ?? ''}
                    onBlur={(e) => {
                      const v = e.target.value || null;
                      if (v !== i.dueDate) run(() => update(i.id, { due_date: v }));
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

// ---------- File requests ----------

export interface FileRequestRow {
  id: string;
  title: string;
  description: string | null;
  status: 'open' | 'fulfilled' | 'cancelled';
  dueDate: string | null;
  fileId: string | null;
}

export function FileRequestsPanel({
  requests,
  create,
  cancel,
}: {
  requests: FileRequestRow[];
  create: (prev: FormState, fd: FormData) => Promise<FormState>;
  cancel: (requestId: string) => Result;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await create(prev, fd);
    if (r?.ok) {
      toast.success('File requested. The client sees it in their portal.');
      form.current?.reset();
    }
    return r;
  }, null);
  const [pending, start] = useTransition();
  const errors = (f: string) => fieldErrors(state, f);
  return (
    <section
      aria-labelledby="requests-heading"
      className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
    >
      <div className="flex flex-col gap-3">
        <h2 id="requests-heading" className="text-lg font-semibold">
          File requests
        </h2>
        {requests.length === 0 ? (
          <EmptyState
            icon={FileQuestion}
            title="No file requests"
            description="Ask the client for logos, photos or access documents."
          />
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{r.title}</span>
                  {r.description ? (
                    <span className="text-sm text-fg-secondary">{r.description}</span>
                  ) : null}
                  {r.dueDate ? (
                    <span className="text-sm text-fg-muted">Due {r.dueDate}</span>
                  ) : null}
                </div>
                <StatusBadge
                  status={r.status}
                  label={
                    r.status === 'open'
                      ? 'Waiting'
                      : r.status === 'fulfilled'
                        ? 'Received'
                        : 'Cancelled'
                  }
                />
                {r.status === 'fulfilled' && r.fileId ? (
                  <a href={`/api/files/${r.fileId}`} className="text-sm">
                    Download
                  </a>
                ) : null}
                {r.status === 'open' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      start(async () => {
                        const res = await cancel(r.id);
                        if (!res.ok) toast.error(res.error.message);
                      });
                    }}
                  >
                    Cancel<span className="sr-only"> request {r.title}</span>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <form ref={form} action={action} className="flex flex-col gap-3" noValidate>
        <h3 className="font-medium">Request a file</h3>
        <FormMessage state={state} />
        <Field label="What do you need?" errors={errors('title')}>
          <Input name="title" required maxLength={200} placeholder="Logo in high resolution" />
        </Field>
        <Field label="Details" errors={errors('description')}>
          <Textarea name="description" maxLength={2000} rows={2} />
        </Field>
        <Field label="Due date" errors={errors('due_date')}>
          <DatePicker name="due_date" />
        </Field>
        <div>
          <SubmitButton>Request file</SubmitButton>
        </div>
      </form>
    </section>
  );
}
