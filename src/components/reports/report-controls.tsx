'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

type Result<T = null> = Promise<ActionResult<T>>;

/** Month (default: last month) or custom dates → generate → open the draft. */
export function NewReportForm({
  defaultMonth,
  generate,
  baseHref,
}: {
  defaultMonth: string;
  generate: (input: unknown) => Result<string>;
  /** Reports list URL; the new report opens at `${baseHref}/${id}`. */
  baseHref: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<'month' | 'custom'>('month');
  const [values, setValues] = useState({ month: defaultMonth, start: '', end: '' });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const name = useId();
  return (
    <form
      className="flex flex-col gap-4 rounded-md border border-border-subtle p-4"
      aria-label="New report"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await generate({ mode, ...values });
          setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
          if (r.ok) {
            toast.success('Report ready to review.');
            router.push(`${baseHref}/${r.data}`);
          } else if (!r.error.fieldErrors) toast.error(r.error.message);
        });
      }}
    >
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-2 text-base font-medium">Period</legend>
        {(['month', 'custom'] as const).map((m) => (
          <label key={m} className="flex items-center gap-2 text-base">
            <input
              type="radio"
              name={name}
              value={m}
              checked={mode === m}
              onChange={() => {
                setMode(m);
              }}
            />
            {m === 'month' ? 'A month' : 'Custom dates'}
          </label>
        ))}
      </fieldset>
      {mode === 'month' ? (
        <Field label="Month" errors={errors.month} className="max-w-xs">
          <Input
            type="month"
            value={values.month}
            onChange={(e) => {
              setValues((v) => ({ ...v, month: e.target.value }));
            }}
          />
        </Field>
      ) : (
        <div className="flex flex-wrap gap-4">
          <Field label="From" errors={errors.start} className="max-w-xs">
            <DatePicker
              value={values.start}
              onChange={(e) => {
                setValues((v) => ({ ...v, start: e.target.value }));
              }}
            />
          </Field>
          <Field label="To" errors={errors.end} className="max-w-xs">
            <DatePicker
              value={values.end}
              onChange={(e) => {
                setValues((v) => ({ ...v, end: e.target.value }));
              }}
            />
          </Field>
        </div>
      )}
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Create report
        </Button>
      </div>
    </form>
  );
}

export function MonthlyReportsToggle({
  initial,
  save,
}: {
  initial: boolean;
  save: (enabled: boolean) => Result;
}) {
  const id = useId();
  const [checked, setChecked] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <Switch
        id={id}
        checked={checked}
        disabled={pending}
        onCheckedChange={(next) => {
          start(async () => {
            const r = await save(next);
            if (r.ok) {
              setChecked(next);
              toast.success(
                next ? 'A draft will be made each month.' : 'Monthly drafts turned off.',
              );
            } else toast.error(r.error.message);
          });
        }}
      />
      <label htmlFor={id} className="text-base text-fg">
        Draft a report every month
      </label>
    </div>
  );
}

/** Title and summary of a draft, plus Refresh, Send and Delete. */
export function ReportEditor({
  title,
  summary,
  clientName,
  backHref,
  saveText,
  refresh,
  send,
  remove,
}: {
  title: string;
  summary: string;
  clientName: string;
  backHref: string;
  saveText: (input: unknown) => Result;
  refresh: () => Result;
  send: () => Result;
  remove: () => Result;
}) {
  const router = useRouter();
  const [values, setValues] = useState({ title, summary });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [confirm, setConfirm] = useState<'send' | 'delete' | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Result, success: string, after?: () => void) => {
    start(async () => {
      const r = await action();
      if (r.ok) {
        toast.success(success);
        setConfirm(null);
        if (after) after();
        else router.refresh();
      } else toast.error(r.error.message);
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        aria-label="Report text"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveText(values);
            setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
            if (r.ok) {
              toast.success('Report saved.');
              router.refresh();
            } else if (!r.error.fieldErrors) toast.error(r.error.message);
          });
        }}
      >
        <Field label="Title" errors={errors.title} className="max-w-xl">
          <Input
            value={values.title}
            maxLength={200}
            onChange={(e) => {
              setValues((v) => ({ ...v, title: e.target.value }));
            }}
          />
        </Field>
        <Field
          label="Summary for the client"
          hint="Your own words: highlights, results, what comes next. Markdown: **bold**, lists."
          errors={errors.summary}
        >
          <Textarea
            rows={8}
            value={values.summary}
            onChange={(e) => {
              setValues((v) => ({ ...v, summary: e.target.value }));
            }}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" loading={pending}>
            Save
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              run(refresh, 'Data refreshed.');
            }}
          >
            Refresh data
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setConfirm('send');
            }}
          >
            Send to client
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setConfirm('delete');
            }}
          >
            Delete draft
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirm === 'send'}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
        title="Send this report?"
        description={`${clientName}'s portal users will see it and get a notification. Save your edits first: a sent report can no longer be changed.`}
        confirmLabel="Send report"
        pending={pending}
        onConfirm={() => {
          run(send, 'Report sent.');
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
        title="Delete this draft?"
        description="The draft and its summary are removed. You can create the report again later."
        confirmLabel="Delete draft"
        destructive
        pending={pending}
        onConfirm={() => {
          run(remove, 'Draft deleted.', () => {
            router.push(backHref);
          });
        }}
      />
    </div>
  );
}
