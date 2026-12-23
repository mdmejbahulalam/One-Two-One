'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function WithdrawButton({
  title,
  withdraw,
}: {
  title: string;
  withdraw: () => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        Withdraw<span className="sr-only"> {title}</span>
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Withdraw this change request?"
        description={`"${title}" will be closed. You can raise a new one any time.`}
        confirmLabel="Withdraw"
        pending={pending}
        onConfirm={() => {
          start(async () => {
            const r = await withdraw();
            if (r.ok) {
              toast.success('Change request withdrawn.');
              setOpen(false);
              router.refresh();
            } else {
              toast.error(r.error.message);
            }
          });
        }}
      />
    </>
  );
}
