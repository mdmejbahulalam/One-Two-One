'use client';

import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { fieldErrors, FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { cn } from '@/lib/utils';

export interface ThreadMessage {
  id: string;
  body: string;
  author: string;
  mine: boolean;
  internal: boolean;
  project: string | null;
  when: React.ReactNode;
}

/** Chronological thread. Internal messages are marked in words, not only by colour. */
export function MessageList({ messages }: { messages: ThreadMessage[] }) {
  if (messages.length === 0) {
    return (
      <p className="text-base text-fg-secondary">No messages yet. Start the conversation below.</p>
    );
  }
  return (
    <ol className="flex flex-col gap-3" aria-label="Messages" data-testid="message-list">
      {messages.map((m) => (
        <li
          key={m.id}
          className={cn(
            'flex flex-col gap-1 rounded-lg border p-3',
            m.internal ? 'border-warning/40 bg-warning-bg' : 'border-border-subtle',
            m.mine && !m.internal && 'bg-hover',
          )}
        >
          <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            <span className="font-medium text-fg">{m.author}</span>
            <span>{m.when}</span>
            {m.project ? <span>· {m.project}</span> : null}
            {m.internal ? (
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <Lock className="size-3.5" aria-hidden /> Internal — client can&apos;t see this
              </span>
            ) : null}
          </p>
          <p className="whitespace-pre-wrap">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}

/**
 * Composer. With `allowInternal` (team side) a mode switch chooses between a message to
 * the client and an internal note; the internal mode is labelled on the field itself.
 */
export function MessageComposer({
  post,
  projects,
  allowInternal = false,
}: {
  post: (form: FormData) => Promise<ActionResult<null>>;
  projects: SelectOption[];
  allowInternal?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<'client' | 'internal'>('client');
  const [project, setProject] = useState('');
  const [state, action] = useActionState((_prev: ActionResult<null> | null, form: FormData) => {
    form.set('visibility', mode);
    form.set('project_id', project);
    return post(form);
  }, null);
  useEffect(() => {
    if (state?.ok) {
      toast.success('Message posted.');
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  const internal = mode === 'internal';
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      {allowInternal ? (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Who can see this message</legend>
          {(
            [
              ['client', 'Message to client'],
              ['internal', 'Internal note'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-base',
                mode === value ? 'border-accent bg-accent-soft' : 'border-border-subtle',
              )}
            >
              <input
                type="radio"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => {
                  setMode(value);
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
      ) : null}
      <Field
        label={internal ? 'Internal — client can’t see this' : 'Message'}
        errors={fieldErrors(state, 'body')}
      >
        <Textarea
          name="body"
          rows={4}
          required
          maxLength={20000}
          className={cn(internal && 'border-warning bg-warning-bg')}
        />
      </Field>
      {projects.length > 0 ? (
        <Field label="About a project (optional)">
          <Select
            options={[{ value: '', label: 'General' }, ...projects]}
            value={project}
            onValueChange={setProject}
            aria-label="About a project"
          />
        </Field>
      ) : null}
      <FormMessage state={state} />
      <SubmitButton className="self-start">
        {internal ? 'Post internal note' : 'Send message'}
      </SubmitButton>
    </form>
  );
}
