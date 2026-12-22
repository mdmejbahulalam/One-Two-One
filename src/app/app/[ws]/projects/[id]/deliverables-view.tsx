'use client';

import { ExternalLink, FileUp, PackageCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { Select, type SelectOption } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { DeliverableRow } from '@/features/delivery/queries';
import type { ActionResult } from '@/lib/errors';
import { DELIVERABLE_STATUS_LABELS } from '@/lib/validation/delivery';

function AddDeliverable({
  tasks,
  create,
}: {
  tasks: SelectOption[];
  create: (form: FormData) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState('');
  const [state, setState] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = state && !state.ok ? state.error.fieldErrors : undefined;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <FileUp aria-hidden /> Add deliverable
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Add deliverable"
        description="Add a link, a file or both. It goes to QC before the client can see it."
      >
        <form
          ref={formRef}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            form.set('task_id', task);
            start(async () => {
              const r = await create(form);
              setState(r);
              if (r.ok) {
                toast.success('Deliverable added.');
                setOpen(false);
                setTask('');
                router.refresh();
              }
            });
          }}
        >
          {state && !state.ok && !errors ? (
            <p role="alert" className="text-base text-danger">
              {state.error.message}
            </p>
          ) : null}
          <Field label="Title" errors={errors?.title}>
            <Input name="title" required maxLength={300} />
          </Field>
          <Field label="Notes" errors={errors?.description}>
            <Textarea name="description" rows={3} maxLength={5000} />
          </Field>
          <Field label="Link" hint="For example a Google Doc or a report URL." errors={errors?.url}>
            <Input name="url" type="url" placeholder="https://" />
          </Field>
          <Field label="File">
            <input name="file" type="file" className="text-base" />
          </Field>
          {tasks.length ? (
            <Field label="Related task">
              <Select
                value={task || 'none'}
                options={[{ value: 'none', label: 'None' }, ...tasks]}
                onValueChange={(v) => {
                  setTask(v === 'none' ? '' : v);
                }}
              />
            </Field>
          ) : null}
          <DialogFooter>
            <Button type="submit" variant="primary" loading={pending}>
              Add deliverable
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReviewDialog({
  title,
  review,
}: {
  title: string;
  review: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (decision: 'pass' | 'fail') => {
    setError(null);
    start(async () => {
      const r = await review({ decision, notes });
      if (r.ok) {
        toast.success(decision === 'pass' ? 'QC passed.' : 'Sent back with notes.');
        setOpen(false);
        setNotes('');
        router.refresh();
      } else setError(r.error.message);
    });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="primary">
          Review<span className="sr-only"> {title}</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`QC review: ${title}`}
        description="Pass it so it can be shared, or fail it with notes for the author."
      >
        <div className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="text-base text-danger">
              {error}
            </p>
          ) : null}
          <Field label="Notes" hint="Required when failing.">
            <Textarea
              rows={4}
              value={notes}
              maxLength={5000}
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <Button
              loading={pending}
              onClick={() => {
                decide('fail');
              }}
            >
              Fail
            </Button>
            <Button
              variant="primary"
              loading={pending}
              onClick={() => {
                decide('pass');
              }}
            >
              Pass QC
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DeliverablesView({
  deliverables,
  tasks,
  members,
  currentUserId,
  timeZone,
  create,
  submit,
  review,
  share,
}: {
  deliverables: DeliverableRow[];
  tasks: SelectOption[];
  members: SelectOption[];
  currentUserId: string;
  timeZone: string;
  create: (form: FormData) => Promise<ActionResult<null>>;
  submit: (id: string) => Promise<ActionResult<null>>;
  review: (id: string, input: unknown) => Promise<ActionResult<null>>;
  share: (id: string) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const name = (id: string | null) => members.find((m) => m.value === id)?.label ?? 'Someone';
  const run = (fn: () => Promise<ActionResult<null>>, msg: string) => {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(msg);
        router.refresh();
      } else toast.error(r.error.message);
    });
  };
  return (
    <section aria-labelledby="deliverables-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="deliverables-heading" className="text-lg font-semibold">
          Deliverables
        </h2>
        <AddDeliverable tasks={tasks} create={create} />
      </div>
      <p className="text-sm text-fg-secondary">
        Draft → Waiting for QC → a reviewer who is not the author passes it → it can be shared with
        the client.
      </p>
      {deliverables.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="No deliverables yet"
          description="Add reports, audits and other work for QC."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {deliverables.map((d) => {
            const isAuthor = d.createdBy === currentUserId;
            const lastFail = d.reviews.find((r) => r.decision === 'fail');
            return (
              <li
                key={d.id}
                className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-raised p-4"
                data-testid="deliverable"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">{d.title}</span>
                  <StatusBadge status={d.status} label={DELIVERABLE_STATUS_LABELS[d.status]} />
                  <span className="text-sm text-fg-muted">by {name(d.createdBy)}</span>
                </div>
                {d.description ? (
                  <p className="text-base text-fg-secondary">{d.description}</p>
                ) : null}
                <div className="flex flex-wrap gap-3 text-base">
                  {d.url ? (
                    <a href={d.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink aria-hidden className="mr-1 inline size-4" /> Open link
                    </a>
                  ) : null}
                  {d.fileId ? (
                    <a href={`/api/files/${d.fileId}`}>{d.fileName ?? 'Download file'}</a>
                  ) : null}
                </div>
                {d.status === 'draft' && lastFail?.notes ? (
                  <p className="rounded-sm bg-warning-bg px-3 py-2 text-sm">
                    QC notes from {name(lastFail.reviewerId)} (
                    <RelativeTime value={lastFail.createdAt} timeZone={timeZone} />
                    ): {lastFail.notes}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {d.status === 'draft' || d.status === 'changes_requested' ? (
                    <Button
                      size="sm"
                      loading={pending}
                      onClick={() => {
                        run(() => submit(d.id), 'Sent to QC.');
                      }}
                    >
                      Submit for QC<span className="sr-only"> {d.title}</span>
                    </Button>
                  ) : null}
                  {d.status === 'qc_pending' ? (
                    isAuthor ? (
                      <span className="text-sm text-fg-muted">
                        Waiting for another team member to review.
                      </span>
                    ) : (
                      <ReviewDialog title={d.title} review={review.bind(null, d.id)} />
                    )
                  ) : null}
                  {d.status === 'qc_passed' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={pending}
                      onClick={() => {
                        run(() => share(d.id), 'Shared with the client.');
                      }}
                    >
                      Share with client<span className="sr-only"> {d.title}</span>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
