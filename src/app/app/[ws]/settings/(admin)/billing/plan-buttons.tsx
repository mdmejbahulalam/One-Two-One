'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function ActionButton({
  label,
  run,
  variant = 'secondary',
}: {
  label: string;
  run: () => Promise<ActionResult<null>>;
  variant?: 'primary' | 'secondary';
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant={variant}
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await run();
          if (!r.ok) toast.error(r.error.message);
        });
      }}
    >
      {label}
    </Button>
  );
}
