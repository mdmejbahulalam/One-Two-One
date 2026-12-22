'use client';

import { useActionState } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { ActionResult } from '@/lib/errors';

/** Typed-name e-signature with the exact consent text the database will store. */
export function SignForm({
  consentText,
  action,
  submitLabel,
}: {
  consentText: string;
  action: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <FormMessage state={state} success="Signed." />
      <Field label="Type your full name" errors={fieldErrors(state, 'name')}>
        <Input name="name" autoComplete="name" required minLength={2} maxLength={200} />
      </Field>
      <div className="flex flex-col gap-1">
        <label className="flex items-start gap-3 text-base">
          <Checkbox name="consent" value="on" required className="mt-0.5" />
          <span>{consentText}</span>
        </label>
        {fieldErrors(state, 'consent')?.map((m) => (
          <p key={m} className="text-sm text-danger">
            {m}
          </p>
        ))}
      </div>
      <div>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
