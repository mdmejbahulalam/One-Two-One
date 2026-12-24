'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import {
  DEFAULT_FEEDBACK_QUESTION,
  REFERRAL_STATUS_LABELS,
  REFERRAL_STATUSES,
  type ReferralStatus,
} from '@/lib/growth';

type Result<T = null> = Promise<ActionResult<T>>;
type Errors = Record<string, string[] | undefined>;

function useSubmit<T>(onOk: (data: T) => void) {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const run = (fn: () => Result<T>) => {
    start(async () => {
      const r = await fn();
      setErrors(r.ok ? {} : (r.error.fieldErrors ?? {}));
      if (r.ok) onOk(r.data);
      else if (!r.error.fieldErrors) toast.error(r.error.message);
    });
  };
  return { errors, pending, run };
}

/** Owner/admin: record that a client renewed (next date, optional new value) or did not. */
export function RenewalForm({
  clientName,
  currency,
  defaultDate,
  record,
}: {
  clientName: string;
  currency: string;
  defaultDate: string;
  record: (input: unknown) => Result;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<'renewed' | 'ended'>('renewed');
  const [values, setValues] = useState({ new_date: defaultDate, new_value: '', note: '' });
  const name = useId();
  const { errors, pending, run } = useSubmit<null>(() => {
    toast.success(outcome === 'renewed' ? 'Renewal recorded.' : 'Marked as not renewing.');
    setOpen(false);
    router.refresh();
  });
  if (!open)
    return (
      <Button
        size="sm"
        variant="secondary"
        aria-label={`Record renewal: ${clientName}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        Record outcome
      </Button>
    );
  return (
    <form
      className="flex w-full flex-col gap-3 rounded-md border border-border-subtle p-3"
      aria-label={`Renewal for ${clientName}`}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => record({ outcome, ...values }));
      }}
    >
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-2 text-base font-medium">Outcome</legend>
        {(['renewed', 'ended'] as const).map((o) => (
          <label key={o} className="flex items-center gap-2 text-base">
            <input
              type="radio"
              name={name}
              value={o}
              checked={outcome === o}
              onChange={() => {
                setOutcome(o);
              }}
            />
            {o === 'renewed' ? 'Renewed' : 'Did not renew'}
          </label>
        ))}
      </fieldset>
      {outcome === 'renewed' ? (
        <div className="flex flex-wrap gap-4">
          <Field label="Next renewal date" errors={errors.new_date} className="max-w-xs">
            <DatePicker
              value={values.new_date}
              onChange={(e) => {
                setValues((v) => ({ ...v, new_date: e.target.value }));
              }}
            />
          </Field>
          <Field
            label={`New monthly value (${currency})`}
            hint="Leave blank to keep the current value."
            errors={errors.new_value}
            className="max-w-xs"
          >
            <Input
              inputMode="decimal"
              value={values.new_value}
              onChange={(e) => {
                setValues((v) => ({ ...v, new_value: e.target.value }));
              }}
            />
          </Field>
        </div>
      ) : (
        <p className="text-sm text-fg-secondary">The client will be marked as ended.</p>
      )}
      <Field label="Note" errors={errors.note}>
        <Textarea
          rows={2}
          value={values.note}
          onChange={(e) => {
            setValues((v) => ({ ...v, note: e.target.value }));
          }}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" loading={pending}>
          Save outcome
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Ask one client for a 0–10 score. */
export function AskFeedbackForm({
  clients,
  ask,
}: {
  clients: { value: string; label: string }[];
  ask: (input: unknown) => Result;
}) {
  const router = useRouter();
  const [values, setValues] = useState({ client_id: '', question: DEFAULT_FEEDBACK_QUESTION });
  const { errors, pending, run } = useSubmit<null>(() => {
    toast.success('Feedback requested.');
    setValues({ client_id: '', question: DEFAULT_FEEDBACK_QUESTION });
    router.refresh();
  });
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-border-subtle p-4"
      aria-label="Ask for feedback"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => ask(values));
      }}
    >
      <Field label="Client" errors={errors.client_id} className="max-w-sm">
        <Select
          options={clients}
          placeholder="Choose a client"
          value={values.client_id}
          onValueChange={(client_id) => {
            setValues((v) => ({ ...v, client_id }));
          }}
        />
      </Field>
      <Field label="Question" errors={errors.question}>
        <Input
          value={values.question}
          onChange={(e) => {
            setValues((v) => ({ ...v, question: e.target.value }));
          }}
        />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Ask for feedback
        </Button>
      </div>
    </form>
  );
}

/** A small action button that refreshes the page on success. */
export function ActionButton({
  label,
  ariaLabel,
  success,
  action,
  variant = 'ghost',
  onDone,
}: {
  label: string;
  ariaLabel?: string;
  success: string;
  action: () => Result<unknown>;
  variant?: 'ghost' | 'secondary' | 'primary';
  onDone?: (data: unknown) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={variant}
      loading={pending}
      aria-label={ariaLabel}
      onClick={() => {
        start(async () => {
          const r = await action();
          if (!r.ok) {
            toast.error(r.error.message);
            return;
          }
          toast.success(success);
          if (onDone) onDone(r.data);
          else router.refresh();
        });
      }}
    >
      {label}
    </Button>
  );
}

/** Owner/admin: change a referral's status, or open its lead after converting. */
export function ReferralControls({
  name,
  status,
  leadHref,
  setStatus,
  convert,
  clientsBase,
}: {
  name: string;
  status: ReferralStatus;
  leadHref: string | null;
  setStatus: (next: string) => Result;
  convert: () => Result<string>;
  clientsBase: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState<string>(status);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label={`Status for ${name}`}
        options={REFERRAL_STATUSES.map((s) => ({ value: s, label: REFERRAL_STATUS_LABELS[s] }))}
        value={value}
        disabled={pending}
        onValueChange={(next) => {
          const previous = value;
          setValue(next);
          start(async () => {
            const r = await setStatus(next);
            if (r.ok) {
              toast.success('Status updated.');
              router.refresh();
            } else {
              setValue(previous);
              toast.error(r.error.message);
            }
          });
        }}
      />
      {leadHref ? (
        <a href={leadHref} className="text-sm">
          Open lead
        </a>
      ) : (
        <ActionButton
          label="Convert to lead"
          ariaLabel={`Convert to lead: ${name}`}
          success="Lead created."
          variant="secondary"
          action={convert}
          onDone={(leadId) => {
            router.push(`${clientsBase}/${String(leadId)}`);
          }}
        />
      )}
    </div>
  );
}

/** Portal: answer an open request with a 0–10 score and an optional comment. */
export function FeedbackAnswerForm({
  question,
  answer,
}: {
  question: string;
  answer: (input: unknown) => Result;
}) {
  const router = useRouter();
  const [score, setScore] = useState<string>('');
  const [comment, setComment] = useState('');
  const name = useId();
  const { errors, pending, run } = useSubmit<null>(() => {
    toast.success('Thank you for your feedback.');
    router.refresh();
  });
  return (
    <form
      className="glass flex flex-col gap-4 p-4"
      aria-label="Your feedback"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => answer({ score, comment }));
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-medium">{question}</legend>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 11 }, (_, n) => String(n)).map((n) => (
            <label
              key={n}
              className="flex min-w-10 cursor-pointer items-center justify-center rounded-md border border-border-subtle px-2 py-1.5 text-base has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-white has-[:focus-visible]:outline-2"
            >
              <input
                type="radio"
                name={name}
                value={n}
                className="sr-only"
                checked={score === n}
                onChange={() => {
                  setScore(n);
                }}
              />
              {n}
            </label>
          ))}
        </div>
        <span className="flex justify-between text-sm text-fg-secondary">
          <span>0 = not at all likely</span>
          <span>10 = extremely likely</span>
        </span>
        {errors.score?.[0] ? (
          <p role="alert" className="text-sm text-danger">
            {errors.score[0]}
          </p>
        ) : null}
      </fieldset>
      <Field label="Anything you would like to add? (optional)" errors={errors.comment}>
        <Textarea
          rows={3}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
          }}
        />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Send feedback
        </Button>
      </div>
    </form>
  );
}

/** Portal: refer a business to the agency. */
export function ReferralForm({ submit }: { submit: (input: unknown) => Result }) {
  const router = useRouter();
  const empty = { referred_name: '', referred_email: '', referred_company: '', note: '' };
  const [values, setValues] = useState(empty);
  const { errors, pending, run } = useSubmit<null>(() => {
    toast.success('Thank you for the referral.');
    setValues(empty);
    router.refresh();
  });
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
  };
  return (
    <form
      className="glass flex flex-col gap-4 p-4"
      aria-label="Refer a business"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => submit(values));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Their name" errors={errors.referred_name}>
          <Input value={values.referred_name} onChange={set('referred_name')} />
        </Field>
        <Field label="Company (optional)" errors={errors.referred_company}>
          <Input value={values.referred_company} onChange={set('referred_company')} />
        </Field>
        <Field
          label="Email (optional)"
          hint="Only share it if they are happy to be contacted."
          errors={errors.referred_email}
        >
          <Input type="email" value={values.referred_email} onChange={set('referred_email')} />
        </Field>
      </div>
      <Field label="How could we help them? (optional)" errors={errors.note}>
        <Textarea rows={3} value={values.note} onChange={set('note')} />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Send referral
        </Button>
      </div>
    </form>
  );
}
