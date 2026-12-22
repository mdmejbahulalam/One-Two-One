'use client';

import { Plus } from 'lucide-react';
import { useState, useTransition } from 'react';
import { fieldErrors } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import type { ActionResult } from '@/lib/errors';

export function NewProjectDialog({
  clients,
  templates,
  create,
  clientId,
  today,
}: {
  clients: SelectOption[];
  templates: SelectOption[];
  create: (input: unknown) => Promise<ActionResult<never>>;
  clientId?: string;
  /** Today in the workspace time zone (default start date). */
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [client, setClient] = useState(clientId ?? '');
  const [template, setTemplate] = useState('');
  const [name, setName] = useState('');
  const [start, setStart] = useState(today);
  const [state, setState] = useState<ActionResult<never> | null>(null);
  const [pending, run] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus aria-hidden /> New project
        </Button>
      </DialogTrigger>
      <DialogContent
        title="New project"
        description="Start blank or from a template; task due dates count from the start date."
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              setState(
                await create({ client_id: client, template_id: template, name, start_date: start }),
              );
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
          <Field label="Project name" errors={fieldErrors(state, 'name')}>
            <Input
              value={name}
              maxLength={200}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          </Field>
          <Field label="Template">
            <Select
              options={[{ value: 'none', label: 'Blank project' }, ...templates]}
              value={template || 'none'}
              onValueChange={(v) => {
                setTemplate(v === 'none' ? '' : v);
              }}
            />
          </Field>
          <Field label="Start date" errors={fieldErrors(state, 'start_date')}>
            <DatePicker
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" variant="primary" loading={pending}>
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
