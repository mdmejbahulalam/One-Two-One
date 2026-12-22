'use client';

import { useActionState } from 'react';
import { FormMessage, SubmitButton } from '@/components/forms/form-status';
import { acceptInvitationAction } from './actions';

export function AcceptForm({ token }: { token: string }) {
  const [state, action] = useActionState(acceptInvitationAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton>Accept invitation</SubmitButton>
    </form>
  );
}
