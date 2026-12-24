'use client';

import { Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { formatMinutes, valueOf } from '@/lib/time/duration';

export interface BillableProject {
  projectId: string;
  name: string;
  minutes: number;
  rateMinor: number | null;
  currency: string;
  lastDate: string;
}

/** Draft invoice: add a project's unbilled time as lines. */
export function BillTimeDialog({
  projects,
  currency,
  today,
  bill,
}: {
  projects: BillableProject[];
  currency: string;
  today: string;
  bill: (input: unknown) => Promise<ActionResult<number>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const usable = projects.filter((p) => p.currency === currency);
  const [projectId, setProjectId] = useState(usable[0]?.projectId ?? '');
  const [through, setThrough] = useState(today);
  const [perTask, setPerTask] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = usable.find((p) => p.projectId === projectId);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <Clock aria-hidden />
        Add time
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Add tracked time"
          description="Unbilled billable time becomes invoice lines at the project's hourly rate. The time is locked while this invoice stands."
        >
          {usable.length === 0 ? (
            <p className="text-base text-fg-secondary">
              This client has no unbilled billable time in {currency}.
            </p>
          ) : (
            <form
              id="bill-time-form"
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  const r = await bill({ project_id: projectId, through, per_task: perTask });
                  if (r.ok) {
                    toast.success(
                      r.data === 1 ? 'Added 1 line.' : `Added ${String(r.data)} lines.`,
                    );
                    setOpen(false);
                    router.refresh();
                  } else setError(r.error.message);
                });
              }}
            >
              {error ? (
                <p role="alert" className="text-base text-danger">
                  {error}
                </p>
              ) : null}
              <Field label="Project">
                <Select
                  value={projectId}
                  options={usable.map((p) => ({
                    value: p.projectId,
                    label: `${p.name} · ${formatMinutes(p.minutes)} unbilled`,
                  }))}
                  onValueChange={setProjectId}
                />
              </Field>
              {chosen ? (
                <p className="text-base" data-testid="bill-time-preview">
                  {chosen.rateMinor === null
                    ? 'This project has no hourly rate yet. Set one on its Time view.'
                    : `Up to ${formatMoney(valueOf(chosen.minutes, chosen.rateMinor), currency)} at ${formatMoney(chosen.rateMinor, currency)}/h (latest entry ${chosen.lastDate}).`}
                </p>
              ) : null}
              <Field label="Include time up to" hint="Later entries stay unbilled.">
                <DatePicker
                  value={through}
                  required
                  onChange={(e) => {
                    setThrough(e.target.value);
                  }}
                />
              </Field>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="bill-per-task"
                  checked={perTask}
                  onCheckedChange={(c) => {
                    setPerTask(c === true);
                  }}
                />
                <label htmlFor="bill-per-task" className="text-base">
                  One line per task
                </label>
              </div>
            </form>
          )}
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            {usable.length ? (
              <Button type="submit" form="bill-time-form" variant="primary" loading={pending}>
                Add to invoice
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Time on this invoice" with Release (drafts only). */
export function InvoiceTime({
  label,
  release,
}: {
  label: string;
  release?: () => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <p className="flex flex-wrap items-center gap-3 text-base" data-testid="invoice-time">
      <Clock aria-hidden className="size-4 text-fg-muted" />
      {label}
      {release ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setOpen(true);
            }}
          >
            Release time
          </Button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Release the tracked time?"
            description="The time becomes unbilled and editable again. The lines it created stay on this draft; edit or remove them yourself."
            confirmLabel="Release time"
            pending={pending}
            onConfirm={() => {
              start(async () => {
                const r = await release();
                if (r.ok) {
                  setOpen(false);
                  toast.success('Time released.');
                  router.refresh();
                } else toast.error(r.error.message);
              });
            }}
          />
        </>
      ) : null}
    </p>
  );
}
