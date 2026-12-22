'use client';

import { useActionState, useRef } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { FormState } from '@/lib/actions';

const KINDS = [
  { value: 'note', label: 'Note' },
  { value: 'call', label: 'Call' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'email', label: 'Email' },
];

/** Log a manual timeline entry (activity) or, with `kind="internal"`, an internal note. */
export function NoteForm({
  action,
  mode,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  mode: 'activity' | 'internal';
}) {
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.ok) form.current?.reset();
    return r;
  }, null);
  const errors = (f: string) => fieldErrors(state, f);
  return (
    <form ref={form} action={formAction} className="flex flex-col gap-3" noValidate>
      <FormMessage state={state} />
      {mode === 'activity' ? (
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Field label="Type" errors={errors('kind')}>
            <Select name="kind" defaultValue="note" options={KINDS} />
          </Field>
          <Field label="Subject" errors={errors('subject')}>
            <Input name="subject" maxLength={300} />
          </Field>
        </div>
      ) : null}
      <Field
        label={mode === 'activity' ? 'What happened?' : 'Internal note'}
        hint={mode === 'internal' ? 'Only your team can see this.' : undefined}
        errors={errors('body')}
      >
        <Textarea name="body" required maxLength={20000} rows={3} />
      </Field>
      <div>
        <SubmitButton>{mode === 'activity' ? 'Log activity' : 'Add note'}</SubmitButton>
      </div>
    </form>
  );
}
