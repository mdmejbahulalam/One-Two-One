'use client';

import { useActionState } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { ActionResult } from '@/lib/errors';

export function ReminderDaysForm({
  initial,
  save,
}: {
  initial: string;
  save: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
}) {
  const [state, action] = useActionState(save, null);
  return (
    <form action={action} className="flex max-w-md flex-col gap-4" aria-label="Reminder days">
      <FormMessage state={state} success="Reminder days saved." />
      <Field
        label="Remind on these days"
        hint="Days relative to the due date, separated by commas: -3 is three days before, 0 the due date, 7 a week late. Leave empty to turn reminders off."
        errors={fieldErrors(state, 'days')}
      >
        <Input name="days" defaultValue={initial} placeholder="-3, 0, 7" />
      </Field>
      <div>
        <SubmitButton>Save reminders</SubmitButton>
      </div>
    </form>
  );
}
