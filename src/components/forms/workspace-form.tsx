'use client';

import { useActionState, useState, useSyncExternalStore } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Combobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CURRENCIES } from '@/config/currencies';
import type { FormState } from '@/lib/actions';
import { slugify } from '@/lib/validation/workspace';

export interface WorkspaceFormValues {
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

interface Props {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: WorkspaceFormValues;
  submitLabel: string;
  successMessage?: string;
}

const noopSubscribe = () => () => undefined;
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c.code, label: c.label }));

/** Name, address (slug), time zone and currency; shared by onboarding and Settings → General. */
export function WorkspaceForm({ action, initial, submitLabel, successMessage }: Props) {
  const [state, formAction] = useActionState(action, null);
  const [name, setName] = useState(initial?.name ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [chosenZone, setTimezone] = useState<string | null>(initial?.timezone ?? null);
  // The browser's zone is the default for a new workspace (server render assumes UTC).
  const detectedZone = useSyncExternalStore(noopSubscribe, browserZone, () => 'UTC');
  const timezone = chosenZone ?? detectedZone;
  const [currency, setCurrency] = useState(initial?.currency ?? 'USD');
  const [zones] = useState(() => Intl.supportedValuesOf('timeZone'));

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} success={successMessage} />
      <Field label="Agency name" errors={fieldErrors(state, 'name')}>
        <Input
          name="name"
          value={name}
          maxLength={120}
          required
          autoComplete="organization"
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
      </Field>
      <Field
        label="Workspace address"
        hint={`/app/${slug || 'your-agency'}`}
        errors={fieldErrors(state, 'slug')}
      >
        <Input
          name="slug"
          value={slug}
          maxLength={48}
          required
          spellCheck={false}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
        />
      </Field>
      <Field
        label="Time zone"
        hint="Due dates and reminders use this zone."
        errors={fieldErrors(state, 'timezone')}
      >
        <Combobox
          name="timezone"
          value={timezone}
          onChange={(v) => {
            if (v) setTimezone(v);
          }}
          options={zones.map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))}
          searchPlaceholder="Search time zones…"
        />
      </Field>
      <Field label="Currency" errors={fieldErrors(state, 'currency')}>
        <Select
          name="currency"
          value={currency}
          onValueChange={setCurrency}
          options={CURRENCY_OPTIONS}
        />
      </Field>
      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
