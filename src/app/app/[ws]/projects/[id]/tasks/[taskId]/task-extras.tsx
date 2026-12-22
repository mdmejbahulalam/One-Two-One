'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function AttachmentUpload({
  upload,
}: {
  upload: (form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const el = e.currentTarget;
        start(async () => {
          const r = await upload(form);
          if (r.ok) {
            el.reset();
            toast.success('File attached.');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      <label className="text-base">
        <span className="sr-only">File to attach</span>
        <input type="file" name="file" required />
      </label>
      <Button type="submit" size="sm" loading={pending}>
        Upload
      </Button>
    </form>
  );
}

export function DeleteTask({
  title,
  remove,
}: {
  title: string;
  remove: () => Promise<ActionResult<never>>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div>
      <Button
        variant="ghost"
        onClick={() => {
          setOpen(true);
        }}
      >
        Delete task
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete "${title}"?`}
        description="The task, its comments and checklist are deleted. Attachments stay in the client's files."
        confirmLabel="Delete task"
        destructive
        pending={pending}
        onConfirm={() => {
          start(async () => {
            const r = await remove();
            if (!r.ok) toast.error(r.error.message);
          });
        }}
      />
    </div>
  );
}
