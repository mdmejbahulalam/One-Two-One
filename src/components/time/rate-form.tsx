'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

/** One money field with Save; used for project and member hourly rates. */
export function RateForm({
  label,
  hint,
  initial,
  save,
  submitLabel = 'Save rate',
}: {
  label: string;
  hint?: string;
  initial: string;
  save: (input: unknown) => Promise<ActionResult<null>>;
  submitLabel?: string;
}) {
  const router = useRouter();
  const [rate, setRate] = useState(initial);
  const [errors, setErrors] = useState<string[] | undefined>();
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save({ rate });
          setErrors(r.ok ? undefined : r.error.fieldErrors?.rate);
          if (r.ok) {
            toast.success('Rate saved.');
            router.refresh();
          } else if (!r.error.fieldErrors) toast.error(r.error.message);
        });
      }}
    >
      <Field label={label} {...(hint ? { hint } : {})} errors={errors} className="w-56">
        <Input
          value={rate}
          inputMode="decimal"
          autoComplete="off"
          onChange={(e) => {
            setRate(e.target.value);
          }}
        />
      </Field>
      <Button type="submit" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
