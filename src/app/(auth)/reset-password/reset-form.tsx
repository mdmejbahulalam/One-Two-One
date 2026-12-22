'use client';

import { useActionState } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { requestPasswordResetAction, updatePasswordAction } from '../actions';

export function ResetRequestForm() {
  const [state, action] = useActionState(requestPasswordResetAction, null);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage
        state={state}
        success="If an account uses that address, a reset link is on its way."
      />
      <Field label="Email" errors={fieldErrors(state, 'email')}>
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action] = useActionState(updatePasswordAction, null);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field
        label="New password"
        hint="At least 10 characters."
        errors={fieldErrors(state, 'password')}
      >
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
        />
      </Field>
      <Field label="Confirm new password" errors={fieldErrors(state, 'confirm')}>
        <Input name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton>Save password</SubmitButton>
    </form>
  );
}
