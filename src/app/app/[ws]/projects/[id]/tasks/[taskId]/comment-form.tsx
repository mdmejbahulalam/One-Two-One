'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';

export function CommentForm({ add }: { add: (input: unknown) => Promise<ActionResult<null>> }) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState('internal');
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await add({ body, visibility });
          if (r.ok) {
            setBody('');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      <Field label="Add a comment">
        <Textarea
          rows={3}
          value={body}
          maxLength={20_000}
          required
          onChange={(e) => {
            setBody(e.target.value);
          }}
        />
      </Field>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Who can see it">
          <Select
            value={visibility}
            options={[
              { value: 'internal', label: 'Team only' },
              { value: 'client', label: 'Client too' },
            ]}
            onValueChange={setVisibility}
          />
        </Field>
        <Button type="submit" loading={pending}>
          Comment
        </Button>
      </div>
    </form>
  );
}
