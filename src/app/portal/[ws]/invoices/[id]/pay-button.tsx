'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function PayButton({
  label,
  pay,
}: {
  label: string;
  pay: () => Promise<ActionResult<null>>;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="primary"
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await pay();
          if (!r.ok) toast.error(r.error.message);
        });
      }}
    >
      {label}
    </Button>
  );
}
