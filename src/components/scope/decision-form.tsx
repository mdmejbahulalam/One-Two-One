'use client';

import { useRouter } from 'next/navigation';
import { useActionState } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

/**
 * Approve / request changes (deliverables) or approve / reject (change requests).
 * With `onBehalf`, an owner/admin records the client's decision and must say how the
 * client gave it.
 */
export function DecisionForm({
  subject,
  kind,
  onBehalf = false,
  decide,
}: {
  subject: string;
  kind: 'deliverable' | 'change';
  onBehalf?: boolean;
  decide: (form: FormData) => Promise<ActionResult<unknown>>;
}) {
  const router = useRouter();
  // The toast is raised here, not in an effect: a decided item re-renders without this
  // form, so an effect on the new state would never run.
  const [state, action] = useActionState(
    async (_prev: ActionResult<unknown> | null, form: FormData) => {
      const result = await decide(form);
      if (result.ok) {
        toast.success('Decision recorded.');
        router.refresh();
      }
      return result;
    },
    null,
  );
  const negative =
    kind === 'deliverable'
      ? { value: 'changes_requested', label: 'Request changes' }
      : { value: 'rejected', label: 'Reject' };
  return (
    <form action={action} className="flex flex-col gap-3" aria-label={`Decide on ${subject}`}>
      {onBehalf ? (
        <Field
          label="How did the client decide?"
          hint='For example "Approved by email on 3 March".'
          errors={fieldErrors(state, 'reason')}
        >
          <Input name="reason" required maxLength={2000} />
        </Field>
      ) : null}
      <Field
        label="Comment"
        hint={kind === 'deliverable' ? 'Required when you request changes.' : 'Optional.'}
        errors={fieldErrors(state, 'comment')}
      >
        <Textarea name="comment" rows={3} maxLength={5000} />
      </Field>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="decision" value="approved">
          Approve<span className="sr-only"> {subject}</span>
        </SubmitButton>
        <SubmitButton name="decision" value={negative.value} variant="secondary">
          {negative.label}
          <span className="sr-only"> for {subject}</span>
        </SubmitButton>
      </div>
    </form>
  );
}
