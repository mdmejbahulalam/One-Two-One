'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function RaiseChangeForm({
  projects,
  raise,
}: {
  projects: SelectOption[];
  raise: (form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [project, setProject] = useState('');
  const [state, action] = useActionState((_prev: ActionResult<null> | null, form: FormData) => {
    form.set('project_id', project);
    return raise(form);
  }, null);
  useEffect(() => {
    if (state?.ok) {
      toast.success('Change request sent to the team.');
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <Field label="What would you like to change?" errors={fieldErrors(state, 'title')}>
        <Input name="title" required maxLength={300} />
      </Field>
      <Field
        label="Details"
        hint="The team will reply with any cost or timing impact for you to approve."
        errors={fieldErrors(state, 'description')}
      >
        <Textarea name="description" rows={4} required maxLength={20000} />
      </Field>
      {projects.length > 0 ? (
        <Field label="Project (optional)">
          <Select
            options={[{ value: '', label: 'Not about a specific project' }, ...projects]}
            value={project}
            onValueChange={setProject}
            aria-label="Project"
          />
        </Field>
      ) : null}
      <FormMessage state={state} />
      <SubmitButton className="self-start">Send change request</SubmitButton>
    </form>
  );
}
