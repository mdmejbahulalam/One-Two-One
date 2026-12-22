'use client';

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import {
  FIELD_TYPES,
  FIELD_TYPE_LABELS,
  HAS_OPTIONS,
  type FieldType,
} from '@/lib/validation/onboarding';

export interface BuilderField {
  key: string;
  type: FieldType;
  label: string;
  help_text: string;
  required: boolean;
  options: string[];
}

interface Props {
  version: number;
  answered: boolean;
  initial: { name: string; description: string; fields: BuilderField[] };
  save: (input: {
    name: string;
    description: string;
    fields: unknown;
  }) => Promise<ActionResult<{ version: number }>>;
}

const typeOptions = FIELD_TYPES.map((t) => ({ value: t, label: FIELD_TYPE_LABELS[t] }));

function newKey() {
  return `new-${crypto.randomUUID()}`;
}

export function FormBuilder({ version, answered, initial, save }: Props) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [fields, setFields] = useState<BuilderField[]>(initial.fields);
  const [addType, setAddType] = useState<FieldType>('text');
  const [announce, setAnnounce] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const baseId = useId();

  function patch(key: string, p: Partial<BuilderField>) {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, ...p } : f)));
  }

  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= fields.length) return;
    const next = [...fields];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setFields(next);
    setAnnounce(
      `"${item.label || 'Field'}" moved to position ${String(to + 1)} of ${String(next.length)}.`,
    );
    // Keep keyboard focus on the same control of the moved field.
    requestAnimationFrame(() => {
      document.getElementById(`${baseId}-${item.key}-${delta < 0 ? 'up' : 'down'}`)?.focus();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Form builder</h2>
          <p className="text-sm text-fg-secondary">
            Version {version}.{' '}
            {answered
              ? 'This version has answers, so saving creates a new version. Existing answers keep theirs.'
              : 'Saving updates this version.'}
          </p>
        </div>
        <Button
          variant="primary"
          loading={pending}
          onClick={() => {
            setError(null);
            start(async () => {
              const r = await save({
                name,
                description,
                fields: fields.map(({ type, label, help_text, required, options }) => ({
                  type,
                  label,
                  help_text,
                  required,
                  options,
                })),
              });
              if (r.ok) toast.success(`Saved as version ${String(r.data.version)}.`);
              else setError(r.error.message);
            });
          }}
        >
          Save form
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      ) : null}
      <div className="grid max-w-3xl gap-4">
        <Field label="Form name">
          <Input
            value={name}
            maxLength={200}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </Field>
        <Field label="Description" hint="Shown to the client above the questions.">
          <Textarea
            value={description}
            maxLength={2000}
            rows={2}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
          />
        </Field>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <ol className="flex max-w-3xl flex-col gap-3" aria-label="Fields">
        {fields.map((f, i) => (
          <li
            key={f.key}
            className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="num text-sm text-fg-muted">{i + 1}.</span>
              <Select
                aria-label={`Type of field ${String(i + 1)}`}
                value={f.type}
                onValueChange={(v) => {
                  patch(f.key, { type: v as FieldType });
                }}
                options={typeOptions}
                className="w-44"
              />
              <div className="ml-auto flex gap-1">
                <Button
                  id={`${baseId}-${f.key}-up`}
                  size="sm"
                  variant="ghost"
                  disabled={i === 0}
                  onClick={() => {
                    move(i, -1);
                  }}
                >
                  <ArrowUp aria-hidden />
                  <span className="sr-only">Move field {i + 1} up</span>
                </Button>
                <Button
                  id={`${baseId}-${f.key}-down`}
                  size="sm"
                  variant="ghost"
                  disabled={i === fields.length - 1}
                  onClick={() => {
                    move(i, 1);
                  }}
                >
                  <ArrowDown aria-hidden />
                  <span className="sr-only">Move field {i + 1} down</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFields((prev) => prev.filter((x) => x.key !== f.key));
                    setAnnounce(`Field ${String(i + 1)} removed.`);
                  }}
                >
                  <Trash2 aria-hidden />
                  <span className="sr-only">Remove field {i + 1}</span>
                </Button>
              </div>
            </div>
            <Field label={f.type === 'section_header' ? 'Heading' : 'Question'}>
              <Input
                value={f.label}
                maxLength={300}
                onChange={(e) => {
                  patch(f.key, { label: e.target.value });
                }}
              />
            </Field>
            <Field label="Help text" hint="Optional hint under the question.">
              <Input
                value={f.help_text}
                maxLength={1000}
                onChange={(e) => {
                  patch(f.key, { help_text: e.target.value });
                }}
              />
            </Field>
            {HAS_OPTIONS.includes(f.type) ? (
              <Field label="Choices" hint="One per line.">
                <Textarea
                  rows={3}
                  value={f.options.join('\n')}
                  onChange={(e) => {
                    patch(f.key, {
                      options: e.target.value
                        .split('\n')
                        .map((o) => o.trimStart())
                        .slice(0, 50),
                    });
                  }}
                  onBlur={() => {
                    patch(f.key, { options: f.options.map((o) => o.trim()).filter(Boolean) });
                  }}
                />
              </Field>
            ) : null}
            {f.type === 'section_header' ? null : (
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${baseId}-${f.key}-required`}
                  checked={f.required}
                  onCheckedChange={(v) => {
                    patch(f.key, { required: v === true });
                  }}
                />
                <label htmlFor={`${baseId}-${f.key}-required`} className="text-base">
                  Required
                </label>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex max-w-3xl flex-wrap items-end gap-2 rounded-lg border border-dashed border-border-strong p-4">
        <Field label="Add a field">
          <Select
            value={addType}
            onValueChange={(v) => {
              setAddType(v as FieldType);
            }}
            options={typeOptions}
            className="w-48"
          />
        </Field>
        <Button
          onClick={() => {
            setFields((prev) => [
              ...prev,
              {
                key: newKey(),
                type: addType,
                label: '',
                help_text: '',
                required: false,
                options: HAS_OPTIONS.includes(addType) ? ['', ''] : [],
              },
            ]);
            setAnnounce(
              `${FIELD_TYPE_LABELS[addType]} field added at position ${String(fields.length + 1)}.`,
            );
          }}
        >
          Add field
        </Button>
      </div>
    </div>
  );
}
