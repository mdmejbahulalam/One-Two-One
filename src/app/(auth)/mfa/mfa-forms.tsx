'use client';

import { useActionState, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { ActionResult } from '@/lib/errors';
import {
  removeFactorAction,
  startEnrollmentAction,
  verifyCodeAction,
  type Enrollment,
} from './actions';

function CodeForm({ factorId, next, label }: { factorId: string; next?: string; label: string }) {
  const [state, action] = useActionState(verifyCodeAction, null);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="factorId" value={factorId} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="6-digit code" errors={fieldErrors(state, 'code')}>
        <Input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          className="font-mono tracking-widest"
        />
      </Field>
      <SubmitButton>{label}</SubmitButton>
    </form>
  );
}

export function ChallengeForm({ factorId, next }: { factorId: string; next?: string }) {
  return <CodeForm factorId={factorId} next={next} label="Verify" />;
}

export function EnrollFlow({ next }: { next?: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult<Enrollment> | null>(null);
  if (result?.ok) {
    const { factorId, qrCode, secret } = result.data;
    return (
      <div className="flex flex-col gap-4">
        <ol className="list-decimal space-y-1 pl-5 text-base text-fg-secondary">
          <li>
            Scan this code with an authenticator app (1Password, Authy, Google Authenticator…).
          </li>
          <li>Enter the 6-digit code it shows.</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL SVG from Supabase Auth */}
        <img
          src={qrCode}
          alt="QR code for your authenticator app"
          width={176}
          height={176}
          className="self-center rounded-md bg-white p-2"
        />
        <details className="text-sm text-fg-secondary">
          <summary className="cursor-pointer">Can’t scan? Enter this key instead</summary>
          <code className="mt-2 block font-mono break-all text-fg">{secret}</code>
        </details>
        <CodeForm factorId={factorId} next={next} label="Turn on two-factor" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={result} />
      <Button
        variant="primary"
        loading={pending}
        onClick={() => {
          start(async () => {
            setResult(await startEnrollmentAction());
          });
        }}
      >
        Set up authenticator app
      </Button>
    </div>
  );
}

export function RemoveFactorForm({ factorId }: { factorId: string }) {
  const [state, action] = useActionState(removeFactorAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <FormMessage state={state} />
      <input type="hidden" name="factorId" value={factorId} />
      <SubmitButton variant="danger" size="sm">
        Remove
      </SubmitButton>
    </form>
  );
}
