'use client';

import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import type { FieldType } from '@/lib/validation/onboarding';

export interface IntakeField {
  id: string;
  type: FieldType;
  label: string;
  help: string | null;
  required: boolean;
  options: string[];
}

type Answers = Record<string, unknown>;
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface Props {
  slug: string;
  fields: IntakeField[];
  initialAnswers: Answers;
  initialFiles: { id: string; name: string }[];
  save: (answers: Answers, submit: boolean) => Promise<ActionResult<{ status: string }>>;
  uploadFile: (fd: FormData) => Promise<ActionResult<{ id: string; name: string }>>;
}

const AUTOSAVE_MS = 800;

function isEmptyAnswer(v: unknown): boolean {
  return (
    v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && v.length === 0)
  );
}

export function IntakeForm({
  slug,
  fields,
  initialAnswers,
  initialFiles,
  save,
  uploadFile,
}: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [fileNames, setFileNames] = useState(
    () => new Map(initialFiles.map((f) => [f.id, f.name])),
  );
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [missing, setMissing] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(answers);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function scheduleSave(next: Answers) {
    latest.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSaveState('saving');
      void save(latest.current, false).then((r) => {
        setSaveState(r.ok ? 'saved' : 'error');
      });
    }, AUTOSAVE_MS);
  }

  function setAnswer(id: string, value: unknown) {
    const next = { ...latest.current, [id]: value };
    setAnswers(next);
    scheduleSave(next);
  }

  async function onFile(field: IntakeField, file: File | undefined) {
    if (!file) return;
    setUploading(field.id);
    const fd = new FormData();
    fd.set('file', file);
    const r = await uploadFile(fd);
    setUploading(null);
    if (!r.ok) {
      toast.error(r.error.message);
      return;
    }
    setFileNames((m) => new Map(m).set(r.data.id, r.data.name));
    const current = latest.current[field.id];
    const existing: unknown[] = Array.isArray(current) ? (current as unknown[]) : [];
    setAnswer(field.id, [...existing, r.data.id]);
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const empty = fields
          .filter((f) => f.required && isEmptyAnswer(latest.current[f.id]))
          .map((f) => f.label);
        setMissing(empty);
        setSubmitError(null);
        if (empty.length) return;
        if (timer.current) clearTimeout(timer.current);
        startSubmit(async () => {
          const r = await save(latest.current, true);
          if (r.ok) {
            toast.success('Thanks! Your answers were sent.');
            router.push(`/portal/${slug}`);
          } else setSubmitError(r.error.message);
        });
      }}
    >
      <p className="text-sm text-fg-secondary" aria-live="polite" data-testid="autosave-status">
        {saveState === 'saving'
          ? 'Saving…'
          : saveState === 'saved'
            ? 'All changes saved'
            : saveState === 'error'
              ? 'Could not save. Check your connection.'
              : 'Your answers save automatically.'}
      </p>
      {fields.map((f) => {
        const value = answers[f.id];
        const inputId = `q-${f.id}`;
        const helpId = f.help ? `${inputId}-help` : undefined;
        const invalid = missing.includes(f.label);
        if (f.type === 'section_header') {
          return (
            <h2 key={f.id} className="border-t border-border-subtle pt-4 text-lg font-semibold">
              {f.label}
            </h2>
          );
        }
        const label = (
          <>
            {f.label}
            {f.required ? <span className="text-fg-muted"> (required)</span> : null}
          </>
        );
        const help = f.help ? (
          <p id={helpId} className="text-sm text-fg-secondary">
            {f.help}
          </p>
        ) : null;
        if (f.type === 'single_select' || f.type === 'multi_select') {
          const selected = Array.isArray(value)
            ? value.map(String)
            : typeof value === 'string'
              ? [value]
              : [];
          return (
            <fieldset
              key={f.id}
              className="flex flex-col gap-2"
              aria-describedby={helpId}
              aria-invalid={invalid || undefined}
            >
              <legend className="font-medium">{label}</legend>
              {help}
              {f.options.map((o, i) => {
                const oid = `${inputId}-${String(i)}`;
                return (
                  <div key={o} className="flex items-center gap-2">
                    {f.type === 'single_select' ? (
                      <input
                        type="radio"
                        id={oid}
                        name={inputId}
                        className="size-4 accent-accent"
                        checked={selected[0] === o}
                        onChange={() => {
                          setAnswer(f.id, o);
                        }}
                      />
                    ) : (
                      <Checkbox
                        id={oid}
                        checked={selected.includes(o)}
                        onCheckedChange={(v) => {
                          setAnswer(
                            f.id,
                            v === true ? [...selected, o] : selected.filter((x) => x !== o),
                          );
                        }}
                      />
                    )}
                    <label htmlFor={oid}>{o}</label>
                  </div>
                );
              })}
              {invalid ? <p className="text-sm text-danger">Choose an answer.</p> : null}
            </fieldset>
          );
        }
        if (f.type === 'checkbox') {
          return (
            <div key={f.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  id={inputId}
                  aria-describedby={helpId}
                  checked={value === true}
                  onCheckedChange={(v) => {
                    setAnswer(f.id, v === true);
                  }}
                />
                <label htmlFor={inputId} className="font-medium">
                  {label}
                </label>
              </div>
              {help}
              {invalid ? <p className="text-sm text-danger">Tick this box to continue.</p> : null}
            </div>
          );
        }
        if (f.type === 'file_upload') {
          const ids = Array.isArray(value) ? value.map(String) : [];
          return (
            <div key={f.id} className="flex flex-col gap-2">
              <label htmlFor={inputId} className="font-medium">
                {label}
              </label>
              {help}
              {ids.length ? (
                <ul className="flex flex-col gap-1">
                  {ids.map((id) => (
                    <li key={id} className="flex items-center gap-2 text-sm">
                      {fileNames.get(id) ?? 'File'}
                      <button
                        type="button"
                        className="rounded-sm text-fg-muted hover:text-fg"
                        onClick={() => {
                          setAnswer(
                            f.id,
                            ids.filter((x) => x !== id),
                          );
                        }}
                      >
                        <X className="size-3" aria-hidden />
                        <span className="sr-only">Remove {fileNames.get(id) ?? 'file'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Input
                id={inputId}
                type="file"
                aria-describedby={helpId}
                aria-invalid={invalid || undefined}
                disabled={uploading === f.id}
                onChange={(e) => {
                  void onFile(f, e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {uploading === f.id ? <p className="text-sm text-fg-secondary">Uploading…</p> : null}
              {invalid ? <p className="text-sm text-danger">Upload a file.</p> : null}
            </div>
          );
        }
        const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
        return (
          <div key={f.id} className="flex flex-col gap-1">
            <label htmlFor={inputId} className="font-medium">
              {label}
            </label>
            {help}
            {f.type === 'long_text' ? (
              <Textarea
                id={inputId}
                rows={4}
                maxLength={10000}
                aria-describedby={helpId}
                aria-invalid={invalid || undefined}
                value={text}
                onChange={(e) => {
                  setAnswer(f.id, e.target.value);
                }}
              />
            ) : (
              <Input
                id={inputId}
                type={f.type === 'text' ? 'text' : f.type}
                maxLength={2000}
                aria-describedby={helpId}
                aria-invalid={invalid || undefined}
                value={text}
                onChange={(e) => {
                  setAnswer(f.id, e.target.value);
                }}
              />
            )}
            {invalid ? <p className="text-sm text-danger">This answer is required.</p> : null}
          </div>
        );
      })}
      {missing.length ? (
        <p role="alert" className="text-base text-danger">
          Please answer: {missing.join(', ')}.
        </p>
      ) : null}
      {submitError ? (
        <p role="alert" className="text-base text-danger">
          {submitError}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="primary" loading={submitting} disabled={uploading !== null}>
          Submit answers
        </Button>
      </div>
    </form>
  );
}
