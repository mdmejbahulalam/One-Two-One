'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { FormMessage } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

type Run = () => Promise<ActionResult<null>>;

export function RunButton({
  label,
  run,
  success,
  variant = 'secondary',
}: {
  label: string;
  run: Run;
  success: string;
  variant?: 'primary' | 'secondary';
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant={variant}
      loading={pending}
      onClick={() => {
        start(async () => {
          const r = await run();
          if (r.ok) {
            toast.success(success);
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      {label}
    </Button>
  );
}

export function DeleteWorkspaceDialog({
  name,
  request,
}: {
  name: string;
  request: (prev: unknown, form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const r = await request(prev, form);
    if (r.ok) {
      toast.success('Workspace deletion scheduled.');
      setOpen(false);
      router.refresh();
    }
    return r;
  }, null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="danger">Delete workspace</Button>
      </DialogTrigger>
      <DialogContent
        title="Delete this workspace?"
        description="Everything in it (clients, projects, invoices, files and the client portal) is permanently deleted after 7 days. Until then you can cancel. Export your data first if you need it."
      >
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <Field label={`Type ${name} to confirm`}>
            <Input
              name="confirm"
              autoComplete="off"
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" variant="danger" loading={pending} disabled={typed !== name}>
              Delete workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
