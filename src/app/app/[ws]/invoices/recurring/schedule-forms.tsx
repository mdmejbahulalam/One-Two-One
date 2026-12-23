'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { NET_DAYS_PRESETS } from '@/lib/validation/invoices';

export function NewScheduleDialog({
  clients,
  currency,
  today,
  create,
}: {
  clients: SelectOption[];
  currency: string;
  today: string;
  create: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [interval, setEvery] = useState('monthly');
  const [net, setNet] = useState('14');
  const [state, action] = useActionState(async (prev: unknown, form: FormData) => {
    const r = await create(prev, form);
    if (r.ok) {
      toast.success('Recurring invoice scheduled.');
      setOpen(false);
      router.refresh();
    }
    return r;
  }, null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus aria-hidden /> New schedule
        </Button>
      </DialogTrigger>
      <DialogContent title="New recurring invoice">
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <Field label="Client" errors={fieldErrors(state, 'client_id')}>
            <Select name="client_id" options={clients} placeholder="Choose a client" />
          </Field>
          <Field label="What is billed" errors={fieldErrors(state, 'description')}>
            <Input name="description" maxLength={500} placeholder="Monthly SEO retainer" required />
          </Field>
          <Field label={`Amount (${currency})`} errors={fieldErrors(state, 'amount')}>
            <Input name="amount" inputMode="decimal" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Every">
              <Select
                name="interval"
                value={interval}
                onValueChange={setEvery}
                options={[
                  { value: 'monthly', label: 'Month' },
                  { value: 'quarterly', label: 'Quarter' },
                  { value: 'yearly', label: 'Year' },
                ]}
              />
            </Field>
            <Field label="Payment terms">
              <Select
                name="net_days"
                value={net}
                onValueChange={setNet}
                options={NET_DAYS_PRESETS.map((d) => ({
                  value: String(d),
                  label: `Net ${String(d)}`,
                }))}
              />
            </Field>
            <Field
              label="First invoice on"
              hint="Later invoices use the same day of the month (or the month's last day)."
              errors={fieldErrors(state, 'next_run_date')}
            >
              <DatePicker name="next_run_date" defaultValue={today} min={today} required />
            </Field>
            <Field label="Last invoice by" hint="Optional." errors={fieldErrors(state, 'end_date')}>
              <DatePicker name="end_date" min={today} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-base">
            <Checkbox name="auto_send" value="on" />
            Send automatically (otherwise each invoice waits as a draft)
          </label>
          <DialogFooter>
            <SubmitButton>Create schedule</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ScheduleControls({
  label,
  active,
  setActive,
  remove,
}: {
  label: string;
  active: boolean;
  setActive: (active: boolean) => Promise<ActionResult<null>>;
  remove: () => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult<null>>, done: string) => {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(done);
        setConfirm(false);
        router.refresh();
      } else {
        toast.error(r.error.message);
      }
    });
  };
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        loading={pending && !confirm}
        onClick={() => {
          run(() => setActive(!active), active ? 'Schedule paused.' : 'Schedule resumed.');
        }}
      >
        {active ? 'Pause' : 'Resume'}
        <span className="sr-only"> schedule for {label}</span>
      </Button>
      <Button
        size="sm"
        variant="danger"
        onClick={() => {
          setConfirm(true);
        }}
      >
        Delete<span className="sr-only"> schedule for {label}</span>
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this schedule?"
        description="No more invoices are created from it. Invoices it already created stay."
        confirmLabel="Delete schedule"
        pending={pending}
        onConfirm={() => {
          run(remove, 'Schedule deleted.');
        }}
      />
    </div>
  );
}
