'use client';

import { useActionState } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { FormState } from '@/lib/actions';
import { CLIENT_STATUSES, CLIENT_STATUS_LABELS, type ClientStatus } from '@/lib/validation/clients';

export interface ClientFormValues {
  name: string;
  website: string;
  industry: string;
  status: ClientStatus;
  renewal_date: string;
  monthly_value: string;
}

export function ClientForm({
  action,
  initial,
  currency,
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: ClientFormValues;
  currency: string;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const errors = (field: string) => fieldErrors(state, field);
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Client name" errors={errors('name')}>
        <Input
          name="name"
          required
          maxLength={200}
          defaultValue={initial?.name}
          autoComplete="organization"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Website" hint="For example acme.com" errors={errors('website')}>
          <Input name="website" maxLength={500} defaultValue={initial?.website} inputMode="url" />
        </Field>
        <Field label="Industry" errors={errors('industry')}>
          <Input name="industry" maxLength={120} defaultValue={initial?.industry} />
        </Field>
        <Field label="Status" errors={errors('status')}>
          <Select
            name="status"
            defaultValue={initial?.status ?? 'lead'}
            options={CLIENT_STATUSES.map((s) => ({ value: s, label: CLIENT_STATUS_LABELS[s] }))}
          />
        </Field>
        <Field label={`Monthly value (${currency})`} errors={errors('monthly_value')}>
          <Input
            name="monthly_value"
            inputMode="decimal"
            defaultValue={initial?.monthly_value}
            placeholder="0"
          />
        </Field>
        <Field label="Renewal date" errors={errors('renewal_date')}>
          <DatePicker name="renewal_date" defaultValue={initial?.renewal_date} />
        </Field>
      </div>
      <div>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
