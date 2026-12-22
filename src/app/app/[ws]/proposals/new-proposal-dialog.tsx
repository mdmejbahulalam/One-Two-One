'use client';

import { Plus } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { fieldErrors } from '@/components/forms/form-status';
import type { ActionResult } from '@/lib/errors';

export function NewProposalDialog({
  clients,
  templates,
  create,
  clientId,
}: {
  clients: SelectOption[];
  templates: SelectOption[];
  create: (input: unknown) => Promise<ActionResult<never>>;
  /** Preselects the client (client hub). */
  clientId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [client, setClient] = useState(clientId ?? '');
  const [template, setTemplate] = useState('');
  const [title, setTitle] = useState('');
  const [state, setState] = useState<ActionResult<never> | null>(null);
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus aria-hidden /> New proposal
        </Button>
      </DialogTrigger>
      <DialogContent
        title="New proposal"
        description="Variables like {{client.name}} are filled in from the client."
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setState(await create({ client_id: client, template_id: template, title }));
            });
          }}
        >
          {state && !state.ok && !state.error.fieldErrors ? (
            <p role="alert" className="text-base text-danger">
              {state.error.message}
            </p>
          ) : null}
          {clientId ? null : (
            <Field label="Client" errors={fieldErrors(state, 'client_id')}>
              <Select
                options={clients}
                value={client}
                onValueChange={setClient}
                placeholder="Choose a client"
              />
            </Field>
          )}
          <Field label="Template" hint="Optional. Fills in sections and fee lines.">
            <Select
              options={[{ value: 'none', label: 'Blank proposal' }, ...templates]}
              value={template || 'none'}
              onValueChange={(v) => {
                setTemplate(v === 'none' ? '' : v);
              }}
            />
          </Field>
          <Field label="Title" errors={fieldErrors(state, 'title')}>
            <Input
              value={title}
              maxLength={300}
              placeholder="SEO retainer for {{client.name}}"
              onChange={(e) => {
                setTitle(e.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" variant="primary" loading={pending}>
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
