'use client';

import { Toaster as Sonner } from 'sonner';

export { toast } from 'sonner';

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
