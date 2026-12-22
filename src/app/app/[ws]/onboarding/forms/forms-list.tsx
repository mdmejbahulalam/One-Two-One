'use client';

import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { FormState } from '@/lib/actions';
import type { ActionResult } from '@/lib/errors';

interface FormRow {
  id: string;
  name: string;
  description: string | null;
  version: number;
  archived: boolean;
  updatedAt: string;
  fieldCount: number;
  submitted: number;
}

export function FormsList({
  slug,
  timeZone,
  forms,
  create,
  setArchived,
}: {
  slug: string;
  timeZone: string;
  forms: FormRow[];
  create: (prev: FormState, fd: FormData) => Promise<FormState>;
  setArchived: (formId: string, archived: boolean) => Promise<ActionResult<unknown>>;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(create, null);
  const [pending, start] = useTransition();
  const errors = (f: string) => fieldErrors(state, f);
  return (
    <section aria-labelledby="forms-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="forms-heading" className="text-lg font-semibold">
            Intake forms
          </h2>
          <p className="text-base text-fg-secondary">
            Questions you send to new clients. Never ask for passwords here.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setOpen(true);
          }}
        >
          New form
        </Button>
      </div>
      {forms.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No intake forms yet"
          description="Create a form, add questions, then send it to a client contact."
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {forms.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/app/${slug}/onboarding/forms/${f.id}/builder`}
                    className="font-medium"
                  >
                    {f.name}
                  </Link>
                  {f.archived ? <Badge>Archived</Badge> : null}
                </span>
                <span className="text-sm text-fg-secondary">
                  Version {f.version} · {f.fieldCount} {f.fieldCount === 1 ? 'field' : 'fields'} ·{' '}
                  {f.submitted} submitted · updated{' '}
                  <RelativeTime value={f.updatedAt} timeZone={timeZone} />
                </span>
              </div>
              <Button asChild size="sm">
                <Link href={`/app/${slug}/onboarding/forms/${f.id}/builder`}>
                  Edit<span className="sr-only"> {f.name}</span>
                </Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  start(async () => {
                    const r = await setArchived(f.id, !f.archived);
                    if (r.ok) toast.success(f.archived ? 'Form restored.' : 'Form archived.');
                    else toast.error(r.error.message);
                  });
                }}
              >
                {f.archived ? 'Restore' : 'Archive'}
                <span className="sr-only"> {f.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="New intake form">
          <form action={action} className="flex flex-col gap-4" noValidate>
            <FormMessage state={state} />
            <Field label="Name" errors={errors('name')}>
              <Input name="name" required maxLength={200} placeholder="New client intake" />
            </Field>
            <Field
              label="Description"
              hint="Shown to the client above the questions."
              errors={errors('description')}
            >
              <Textarea name="description" maxLength={2000} rows={3} />
            </Field>
            <DialogFooter>
              <SubmitButton>Create and add fields</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
