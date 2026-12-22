'use client';

import { useId, useState, useTransition } from 'react';
import { FormMessage } from '@/components/forms/form-status';
import { Switch } from '@/components/ui/checkbox';
import type { ActionResult } from '@/lib/errors';

export function RequireMfaToggle({
  initial,
  action,
}: {
  initial: boolean;
  action: (enabled: boolean) => Promise<ActionResult<unknown>>;
}) {
  const id = useId();
  const [checked, setChecked] = useState(initial);
  const [result, setResult] = useState<ActionResult<unknown> | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={result} success="Saved." />
      <div className="flex items-center gap-3">
        <Switch
          id={id}
          checked={checked}
          disabled={pending}
          onCheckedChange={(next) => {
            start(async () => {
              const r = await action(next);
              setResult(r);
              if (r.ok) setChecked(next);
            });
          }}
        />
        <label htmlFor={id} className="text-base text-fg">
          Require two-factor authentication
        </label>
      </div>
    </div>
  );
}
