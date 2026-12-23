'use client';

import { useEffect } from 'react';
import { useFormStatus } from 'react-dom';
import { showPlanLimit } from '@/components/billing/plan-limit-dialog';
import { Button, type ButtonProps } from '@/components/ui/button';
import type { ActionResult } from '@/lib/errors';

/** Submit button that shows progress while its form's action runs. */
export function SubmitButton({ children, ...props }: Omit<ButtonProps, 'type' | 'loading'>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" loading={pending} {...props}>
      {children}
    </Button>
  );
}

/** Form-level error (or success note) from a Server Action result, announced to screen readers. */
export function FormMessage({
  state,
  success,
}: {
  state: ActionResult<unknown> | null;
  success?: string;
}) {
  const planLimit = state?.ok === false && state.error.code === 'PLAN_LIMIT';
  useEffect(() => {
    if (planLimit) showPlanLimit();
  }, [planLimit, state]);
  if (!state) return null;
  if (state.ok) {
    return success ? (
      <p
        role="status"
        className="rounded-sm border border-success/30 bg-success-bg px-3 py-2 text-base text-success"
      >
        {success}
      </p>
    ) : null;
  }
  return (
    <p
      role="alert"
      className="rounded-sm border border-danger-solid/40 bg-danger-bg px-3 py-2 text-base text-danger"
    >
      {state.error.message}
    </p>
  );
}

export function fieldErrors(
  state: ActionResult<unknown> | null,
  field: string,
): string[] | undefined {
  return state && !state.ok ? state.error.fieldErrors?.[field] : undefined;
}
