'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { signInAction } from '../actions';

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signInAction, null);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Email" errors={fieldErrors(state, 'email')}>
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" errors={fieldErrors(state, 'password')}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton>Sign in</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/reset-password">Forgot password?</Link>
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'}>
          Create an account
        </Link>
      </div>
    </form>
  );
}
