'use client';

import { toast as sonner, Toaster as Sonner } from 'sonner';
import { isPlanLimitMessage, showPlanLimit } from '@/components/billing/plan-limit-dialog';

/** sonner's toast; a plan-limit error opens the upgrade dialog instead of a toast. */
export const toast = Object.assign(
  (...args: Parameters<typeof sonner>) => sonner(...args),
  sonner,
  {
    error: (
      message: Parameters<typeof sonner.error>[0],
      data?: Parameters<typeof sonner.error>[1],
    ) => {
      if (typeof message === 'string' && isPlanLimitMessage(message)) {
        showPlanLimit();
        return 0;
      }
      return sonner.error(message, data);
    },
  },
);

/** Toast host; mounted once in the root layout. Toasts are announced politely. */
export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: '!bg-panel-solid !border-border-strong !text-fg',
          description: '!text-fg-secondary',
        },
      }}
    />
  );
}
