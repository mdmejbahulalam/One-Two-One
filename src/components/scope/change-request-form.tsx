'use client';

import { Pencil, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { fieldErrors, FormMessage } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export interface ProjectChoice {
  id: string;
  name: string;
  milestones: { id: string; title: string }[];
}

export interface ChangeRequestDefaults {
  title: string;
  description: string;
  fee: string;
  days: string;
  projectId: string;
  milestoneId: string;
  invoiceOnApproval: boolean;
}

const EMPTY: ChangeRequestDefaults = {
  title: '',
  description: '',
  fee: '',
  days: '',
  projectId: '',
  milestoneId: '',
  invoiceOnApproval: true,
};

/** Create (team) or edit/price (open request) a change request. */
export function ChangeRequestDialog({
  mode,
  currency,
  projects,
  defaults = EMPTY,
  save,
  subject,
}: {
  mode: 'create' | 'edit';
  currency: string;
  projects: ProjectChoice[];
  defaults?: ChangeRequestDefaults;
  save: (form: FormData) => Promise<ActionResult<null>>;
  subject?: string;
}) {
  const router = useRouter();
  const invoiceId = useId();
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState(defaults.projectId);
  const [milestone, setMilestone] = useState(defaults.milestoneId);
  const [state, setState] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const milestones = projects.find((p) => p.id === project)?.milestones ?? [];
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setState(null);
      }}
    >
      <DialogTrigger asChild>
        {mode === 'create' ? (
          <Button variant="primary">
            <Plus aria-hidden /> New change request
          </Button>
        ) : (
          <Button size="sm">
            <Pencil aria-hidden /> Edit<span className="sr-only"> {subject}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        title={mode === 'create' ? 'New change request' : 'Edit change request'}
        description="The client approves the fee and date impact before anything changes."
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            form.set('project_id', project);
            form.set('milestone_id', milestones.some((m) => m.id === milestone) ? milestone : '');
            start(async () => {
              const r = await save(form);
              setState(r);
              if (r.ok) {
                toast.success(
                  mode === 'create' ? 'Change request created.' : 'Change request saved.',
                );
                setOpen(false);
                router.refresh();
              }
            });
          }}
        >
          <Field label="Title" errors={fieldErrors(state, 'title')}>
            <Input name="title" required maxLength={300} defaultValue={defaults.title} />
          </Field>
          <Field label="What changes" errors={fieldErrors(state, 'description')}>
            <Textarea
              name="description"
              rows={4}
              maxLength={20000}
              defaultValue={defaults.description}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={`Fee change (${currency})`}
              hint="Use a minus sign for a reduction."
              errors={fieldErrors(state, 'fee_delta')}
            >
              <Input
                name="fee_delta"
                inputMode="decimal"
                defaultValue={defaults.fee}
                placeholder="0"
              />
            </Field>
            <Field
              label="Timeline change (days)"
              hint="Moves the project end date."
              errors={fieldErrors(state, 'date_delta')}
            >
              <Input
                name="date_delta"
                inputMode="numeric"
                defaultValue={defaults.days}
                placeholder="0"
              />
            </Field>
          </div>
          {projects.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project">
                <Select
                  options={[
                    { value: '', label: 'No project' },
                    ...projects.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                  value={project}
                  onValueChange={(v) => {
                    setProject(v);
                    setMilestone('');
                  }}
                  aria-label="Project"
                />
              </Field>
              <Field label="Milestone">
                <Select
                  options={[
                    { value: '', label: 'No milestone' },
                    ...milestones.map((m) => ({ value: m.id, label: m.title })),
                  ]}
                  value={milestone}
                  onValueChange={setMilestone}
                  disabled={milestones.length === 0}
                  aria-label="Milestone"
                />
              </Field>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <Checkbox
              id={invoiceId}
              name="invoice_on_approval"
              value="on"
              defaultChecked={defaults.invoiceOnApproval}
            />
            <label htmlFor={invoiceId}>
              Add the fee to the client&apos;s draft invoice when approved
            </label>
          </div>
          <FormMessage state={state} />
          <DialogFooter>
            <Button type="submit" variant="primary" loading={pending}>
              {mode === 'create' ? 'Create change request' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
