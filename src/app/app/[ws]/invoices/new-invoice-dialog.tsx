'use client';

import { Plus } from 'lucide-react';
import { useActionState, useState } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select, type SelectOption } from '@/components/ui/select';
import type { ActionResult } from '@/lib/errors';
import { cn } from '@/lib/utils';

const SOURCES = [
  { value: 'blank', label: 'Blank invoice' },
  { value: 'proposal', label: 'From an accepted proposal' },
  { value: 'changes', label: 'From approved change requests' },
] as const;
type Source = (typeof SOURCES)[number]['value'];

export function NewInvoiceDialog({
  clients,
  proposals,
  create,
  clientId,
}: {
  clients: SelectOption[];
  proposals: SelectOption[];
  create: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
  /** Preselects the client (client hub). */
  clientId?: string;
}) {
  const [source, setSource] = useState<Source>('blank');
  const [state, action] = useActionState(create, null);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus aria-hidden /> New invoice
        </Button>
      </DialogTrigger>
      <DialogContent title="New invoice" description="You can edit every line before sending.">
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-base font-medium">Start from</legend>
            {SOURCES.map((s) => (
              <label
                key={s.value}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-base',
                  source === s.value ? 'border-accent bg-accent-soft' : 'border-border-subtle',
                )}
              >
                <input
                  type="radio"
                  name="source"
                  value={s.value}
                  checked={source === s.value}
                  onChange={() => {
                    setSource(s.value);
                  }}
                />
                {s.label}
              </label>
            ))}
          </fieldset>
          {source === 'proposal' ? (
            <Field
              label="Proposal"
              hint={proposals.length ? undefined : 'No accepted proposals yet.'}
              errors={fieldErrors(state, 'proposal_id')}
            >
              <Select name="proposal_id" options={proposals} placeholder="Choose a proposal" />
            </Field>
          ) : clientId ? (
            <input type="hidden" name="client_id" value={clientId} />
          ) : (
            <Field label="Client" errors={fieldErrors(state, 'client_id')}>
              <Select name="client_id" options={clients} placeholder="Choose a client" />
            </Field>
          )}
          <DialogFooter>
            <SubmitButton>Create draft</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
