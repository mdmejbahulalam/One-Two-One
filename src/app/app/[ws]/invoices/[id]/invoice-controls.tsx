'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { PAYMENT_METHOD_LABELS } from '@/lib/validation/invoices';

type Run = () => Promise<ActionResult<null>>;

/** A button that confirms, runs an action and reports the outcome. */
function ConfirmAction({
  label,
  title,
  description,
  confirmLabel,
  run,
  success,
  variant = 'secondary',
}: {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  run: Run;
  success: string;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        variant={variant}
        onClick={() => {
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        pending={pending}
        onConfirm={() => {
          start(async () => {
            const r = await run();
            if (r.ok) {
              toast.success(success);
              setOpen(false);
              router.refresh();
            } else {
              toast.error(r.error.message);
            }
          });
        }}
      />
    </>
  );
}

export function InvoiceControls({
  status,
  number,
  clientName,
  totalLabel,
  send,
  voidInvoice,
  deleteDraft,
}: {
  status: string;
  number: string;
  clientName: string;
  totalLabel: string;
  send: Run;
  voidInvoice: Run;
  deleteDraft: Run;
}) {
  if (status === 'draft') {
    return (
      <>
        <ConfirmAction
          label="Send invoice"
          variant="primary"
          title={`Send ${number}?`}
          description={`${clientName}'s billing contacts get an email with the PDF (${totalLabel}). A sent invoice can no longer be edited.`}
          confirmLabel="Send invoice"
          run={send}
          success="Invoice sent."
        />
        <ConfirmAction
          label="Delete draft"
          variant="danger"
          title={`Delete ${number}?`}
          description="The draft and its lines are removed. This cannot be undone."
          confirmLabel="Delete draft"
          run={deleteDraft}
          success="Draft deleted."
        />
      </>
    );
  }
  if (status === 'sent' || status === 'partial' || status === 'overdue') {
    return (
      <ConfirmAction
        label="Void invoice"
        variant="danger"
        title={`Void ${number}?`}
        description="The invoice stays on record marked Void and nothing more is due. Payments already recorded stay. This cannot be undone."
        confirmLabel="Void invoice"
        run={voidInvoice}
        success="Invoice voided."
      />
    );
  }
  return null;
}

export function RecordPaymentDialog({
  currency,
  dueLabel,
  dueAmount,
  today,
  record,
}: {
  currency: string;
  dueLabel: string;
  dueAmount: string;
  today: string;
  record: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState('bank');
  const [state, action] = useActionState(async (prev: unknown, form: FormData) => {
    const r = await record(prev, form);
    if (r.ok) {
      toast.success('Payment recorded.');
      setOpen(false);
      router.refresh();
    }
    return r;
  }, null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">Record payment</Button>
      </DialogTrigger>
      <DialogContent title="Record payment" description={`Still due: ${dueLabel}.`}>
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <Field label={`Amount (${currency})`} errors={fieldErrors(state, 'amount')}>
            <Input name="amount" inputMode="decimal" defaultValue={dueAmount} required />
          </Field>
          <Field label="Date received" errors={fieldErrors(state, 'paid_on')}>
            <DatePicker name="paid_on" defaultValue={today} max={today} required />
          </Field>
          <Field label="Method">
            <Select
              name="method"
              value={method}
              onValueChange={setMethod}
              options={(['bank', 'manual', 'other'] as const).map((m) => ({
                value: m,
                label: PAYMENT_METHOD_LABELS[m],
              }))}
            />
          </Field>
          <Field
            label="Reference"
            hint="Optional, e.g. the bank reference."
            errors={fieldErrors(state, 'reference')}
          >
            <Input name="reference" maxLength={200} />
          </Field>
          <DialogFooter>
            <SubmitButton>Record payment</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
