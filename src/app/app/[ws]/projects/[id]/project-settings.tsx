'use client';

import { Settings2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  type ProjectStatus,
} from '@/lib/validation/delivery';

interface Values {
  name: string;
  description: string;
  status: ProjectStatus;
  start_date: string;
  end_date: string;
  budget: string;
}

export function ProjectSettings({
  initial,
  currency,
  save,
}: {
  initial: Values;
  currency: string;
  save: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(initial);
  const [state, setState] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = state && !state.ok ? state.error.fieldErrors : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setV(initial);
          setState(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <Settings2 aria-hidden /> Edit project
        </Button>
      </DialogTrigger>
      <DialogContent title="Edit project">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await save(v);
              setState(r);
              if (r.ok) {
                toast.success('Project saved.');
                setOpen(false);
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
          <Field label="Name" errors={errors?.name}>
            <Input
              value={v.name}
              maxLength={200}
              onChange={(e) => {
                setV({ ...v, name: e.target.value });
              }}
            />
          </Field>
          <Field label="Description" errors={errors?.description}>
            <Textarea
              rows={3}
              value={v.description}
              onChange={(e) => {
                setV({ ...v, description: e.target.value });
              }}
            />
          </Field>
          <Field label="Status">
            <Select
              value={v.status}
              options={PROJECT_STATUSES.map((s) => ({ value: s, label: PROJECT_STATUS_LABELS[s] }))}
              onValueChange={(s) => {
                const status = PROJECT_STATUSES.find((x) => x === s);
                if (status) setV({ ...v, status });
              }}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" errors={errors?.start_date}>
              <DatePicker
                value={v.start_date}
                onChange={(e) => {
                  setV({ ...v, start_date: e.target.value });
                }}
              />
            </Field>
            <Field label="End date" errors={errors?.end_date}>
              <DatePicker
                value={v.end_date}
                onChange={(e) => {
                  setV({ ...v, end_date: e.target.value });
                }}
              />
            </Field>
          </div>
          <Field label={`Budget (${currency})`} hint="Optional." errors={errors?.budget}>
            <Input
              inputMode="decimal"
              value={v.budget}
              onChange={(e) => {
                setV({ ...v, budget: e.target.value });
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="submit" variant="primary" loading={pending}>
              Save project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
