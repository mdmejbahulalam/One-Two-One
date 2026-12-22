'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { signUpAction } from '../actions';

export function SignupForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signUpAction, null);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Your name" errors={fieldErrors(state, 'fullName')}>
        <Input name="fullName" autoComplete="name" required maxLength={200} />
      </Field>
      <Field label="Work email" errors={fieldErrors(state, 'email')}>
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field
        label="Password"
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
      <SubmitButton>Create account</SubmitButton>
      <p className="text-sm text-fg-secondary">
        Already have an account?{' '}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}>Sign in</Link>
      </p>
    </form>
  );
}
