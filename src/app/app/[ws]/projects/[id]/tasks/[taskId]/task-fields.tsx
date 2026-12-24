'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { TASK_PRIORITIES, TASK_STATUS_LABELS, TASK_STATUSES } from '@/lib/projects/schedule';
import { PRIORITY_LABELS } from '@/lib/validation/delivery';

interface Values {
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee_id: string;
  due_date: string;
  visibility: string;
  estimate_minutes: string;
}

export function TaskFields({
  initial,
  members,
  save,
}: {
  initial: Values;
  members: SelectOption[];
  save: (patch: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [state, setState] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = state && !state.ok ? state.error.fieldErrors : undefined;
  const set = (k: keyof Values, value: string) => {
    setV((s) => ({ ...s, [k]: value }));
  };
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save({ ...v, assignee_id: v.assignee_id || null });
          setState(r);
          if (r.ok) {
            toast.success('Task saved.');
            router.refresh();
          }
        });
      }}
    >
      {state && !state.ok && !errors ? (
        <p role="alert" className="text-base text-danger">
          {state.error.message}
        </p>
      ) : null}
      <Field label="Title" errors={errors?.title}>
        <Input
          value={v.title}
          maxLength={300}
          className="text-lg font-semibold"
          onChange={(e) => {
            set('title', e.target.value);
          }}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Status">
          <Select
            value={v.status}
            options={TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }))}
            onValueChange={(x) => {
              set('status', x);
            }}
          />
        </Field>
        <Field label="Priority">
          <Select
            value={v.priority}
            options={TASK_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
            onValueChange={(x) => {
              set('priority', x);
            }}
          />
        </Field>
        <Field label="Owner">
          <Select
            value={v.assignee_id || 'none'}
            options={[{ value: 'none', label: 'No owner' }, ...members]}
            onValueChange={(x) => {
              set('assignee_id', x === 'none' ? '' : x);
            }}
          />
        </Field>
        <Field label="Due date" errors={errors?.due_date}>
          <DatePicker
            value={v.due_date}
            onChange={(e) => {
              set('due_date', e.target.value);
            }}
          />
        </Field>
        <Field label="Estimate" hint="For example 6h or 1h 30m." errors={errors?.estimate_minutes}>
          <Input
            value={v.estimate_minutes}
            autoComplete="off"
            onChange={(e) => {
              set('estimate_minutes', e.target.value);
            }}
          />
        </Field>
        <Field label="Visibility" hint="Client-visible tasks show in their portal.">
          <Select
            value={v.visibility}
            options={[
              { value: 'internal', label: 'Team only' },
              { value: 'client', label: 'Client can see' },
            ]}
            onValueChange={(x) => {
              set('visibility', x);
            }}
          />
        </Field>
      </div>
      <Field label="Description" errors={errors?.description}>
        <Textarea
          rows={5}
          value={v.description}
          onChange={(e) => {
            set('description', e.target.value);
          }}
        />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Save task
        </Button>
      </div>
    </form>
  );
}
