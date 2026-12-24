'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { formatMinutes } from '@/lib/time/duration';

export interface EntryValues {
  entry_date: string;
  duration: string;
  note: string;
  billable: boolean;
}

export function entryValues(e: {
  entryDate: string;
  minutes: number | null;
  note: string | null;
  billable: boolean;
}): EntryValues {
  return {
    entry_date: e.entryDate,
    duration: e.minutes === null ? '' : formatMinutes(e.minutes),
    note: e.note ?? '',
    billable: e.billable,
  };
}

/** Date, duration, note and billable; used to log time and to edit an entry. */
export function EntryForm({
  initial,
  submitLabel,
  save,
  onSaved,
  idPrefix,
}: {
  initial: EntryValues;
  submitLabel: string;
  save: (input: unknown) => Promise<ActionResult<null>>;
  onSaved?: () => void;
  idPrefix: string;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [state, setState] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = state && !state.ok ? state.error.fieldErrors : undefined;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save(v);
          setState(r);
          if (r.ok) {
            toast.success('Time saved.');
            setV((s) => ({ ...s, duration: initial.duration, note: initial.note }));
            onSaved?.();
            router.refresh();
          } else if (!r.error.fieldErrors) toast.error(r.error.message);
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_8rem_1fr]">
        <Field label="Date" errors={errors?.entry_date}>
          <DatePicker
            value={v.entry_date}
            required
            onChange={(e) => {
              setV((s) => ({ ...s, entry_date: e.target.value }));
            }}
          />
        </Field>
        <Field label="Duration" hint="1h 30m, 45m or 1:30" errors={errors?.duration}>
          <Input
            value={v.duration}
            required
            inputMode="text"
            autoComplete="off"
            onChange={(e) => {
              setV((s) => ({ ...s, duration: e.target.value }));
            }}
          />
        </Field>
        <Field label="Note" errors={errors?.note}>
          <Input
            value={v.note}
            maxLength={2000}
            onChange={(e) => {
              setV((s) => ({ ...s, note: e.target.value }));
            }}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${idPrefix}-billable`}
            checked={v.billable}
            onCheckedChange={(c) => {
              setV((s) => ({ ...s, billable: c === true }));
            }}
          />
          <label htmlFor={`${idPrefix}-billable`} className="text-base">
            Billable
          </label>
        </div>
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
