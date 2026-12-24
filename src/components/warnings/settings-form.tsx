'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import type { WarningSettings } from '@/lib/warnings';

const FIELDS: { name: keyof WarningSettings; label: string; hint: string }[] = [
  {
    name: 'late_payment_days',
    label: 'Late payment (days past due)',
    hint: 'Owners and admins only.',
  },
  {
    name: 'client_reply_days',
    label: 'Client slow to reply (days)',
    hint: 'A shared deliverable or a team change request still waiting.',
  },
  {
    name: 'team_reply_days',
    label: 'Reply owed (days)',
    hint: "The client's last message has no answer.",
  },
  {
    name: 'scope_requests',
    label: 'Scope creep (change requests in 30 days)',
    hint: 'Per project.',
  },
  {
    name: 'scope_budget_pct',
    label: 'Budget burn (% of budget in tracked time)',
    hint: 'Projects with a budget and an hourly rate.',
  },
];

export function WarningSettingsForm({
  initial,
  save,
}: {
  initial: WarningSettings;
  save: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      FIELDS.map((f) => [f.name, initial[f.name] === null ? '' : String(initial[f.name])]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save(values);
          setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
          if (r.ok) {
            toast.success('Thresholds saved.');
            router.refresh();
          } else if (!r.error.fieldErrors) toast.error(r.error.message);
        });
      }}
    >
      {FIELDS.map((f) => (
        <Field
          key={f.name}
          label={f.label}
          hint={f.hint}
          errors={errors[f.name]}
          className="max-w-sm"
        >
          <Input
            value={values[f.name] ?? ''}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Off"
            onChange={(e) => {
              setValues((v) => ({ ...v, [f.name]: e.target.value }));
            }}
          />
        </Field>
      ))}
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Save thresholds
        </Button>
      </div>
    </form>
  );
}
