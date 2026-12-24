'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

type Result = Promise<ActionResult<null>>;
type Errors = Record<string, string[] | undefined>;

const PLANS = [
  { value: 'free', label: 'Free' },
  { value: 'pro', label: 'Pro' },
  { value: 'agency', label: 'Agency' },
];

export function PlanForm({
  current,
  setPlan,
}: {
  current: string;
  setPlan: (input: unknown) => Result;
}) {
  const router = useRouter();
  const [plan, setPlanValue] = useState(current);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <form
      aria-label="Change plan"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setPlan({ plan, note });
          setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
          if (r.ok) {
            toast.success('Plan changed.');
            setNote('');
            router.refresh();
          } else if (!r.error.fieldErrors) toast.error(r.error.message);
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Plan" errors={errors.plan} className="w-40">
          <Select options={PLANS} value={plan} onValueChange={setPlanValue} />
        </Field>
        <Field label="Note (why)" errors={errors.note} className="min-w-60 flex-1">
          <Input
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" loading={pending} disabled={plan === current}>
          Change plan
        </Button>
      </div>
      <p className="text-sm text-fg-secondary">
        A manual plan stays until you change it or the workspace&apos;s billing updates it.
      </p>
    </form>
  );
}

export function SuspendForm({
  name,
  suspend,
}: {
  name: string;
  suspend: (input: unknown) => Result;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <Field
        label="Reason"
        hint="The workspace's team and clients see this."
        errors={errors.reason}
      >
        <Textarea
          rows={2}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
      </Field>
      <div>
        <Button
          variant="danger"
          onClick={() => {
            setOpen(true);
          }}
        >
          Suspend workspace
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Suspend ${name}?`}
        description="Its team and its clients lose access until you lift the suspension. Scheduled jobs keep running."
        confirmLabel="Suspend"
        destructive
        pending={pending}
        onConfirm={() => {
          start(async () => {
            const r = await suspend({ reason });
            setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
            setOpen(false);
            if (r.ok) {
              toast.success('Workspace suspended.');
              setReason('');
              router.refresh();
            } else if (!r.error.fieldErrors) toast.error(r.error.message);
          });
        }}
      />
    </div>
  );
}

export function UnsuspendButton({ unsuspend }: { unsuspend: () => Result }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="primary"
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await unsuspend();
          if (r.ok) {
            toast.success('Suspension lifted.');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      Lift suspension
    </Button>
  );
}
