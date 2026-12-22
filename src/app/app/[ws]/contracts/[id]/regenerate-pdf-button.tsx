'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function RegeneratePdfButton({
  regenerate,
  hasPdf,
}: {
  regenerate: () => Promise<ActionResult<null>>;
  hasPdf: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await regenerate();
          if (r.ok) {
            toast.success('Signed PDF created.');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      {hasPdf ? 'Re-create signed PDF' : 'Create signed PDF'}
    </Button>
  );
}
