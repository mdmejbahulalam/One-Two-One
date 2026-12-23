'use client';

import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function FileRequestUpload({
  title,
  upload,
  success,
}: {
  title: string;
  upload: (fd: FormData) => Promise<ActionResult<unknown>>;
  /** Toast after upload; defaults to thanking for the requested file. */
  success?: string;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const formEl = e.currentTarget;
        const fd = new FormData(formEl);
        setError(null);
        start(async () => {
          const r = await upload(fd);
          if (r.ok) {
            toast.success(success ?? `Thanks! We received "${title}".`);
            formEl.reset();
          } else setError(r.error.message);
        });
      }}
    >
      <label htmlFor={id} className="sr-only">
        File for {title}
      </label>
      <Input id={id} type="file" name="file" required className="max-w-xs" />
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        Upload<span className="sr-only"> {title}</span>
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
