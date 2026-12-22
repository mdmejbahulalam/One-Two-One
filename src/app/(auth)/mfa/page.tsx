import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';
import { ChallengeForm, EnrollFlow, RemoveFactorForm } from './mfa-forms';

export const metadata: Metadata = { title: 'Two-factor authentication' };

export default async function MfaPage({ searchParams }: PageProps<'/mfa'>) {
  await requireUser('/mfa');
  const { next } = await searchParams;
  const nextPath = typeof next === 'string' ? safeNextPath(next) : undefined;
  const supabase = await createClient();
  const [{ data: factors }, { data: aal }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const verified = factors?.totp ?? [];

  if (verified.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-fg">Set up two-factor authentication</h1>
          <p className="text-base text-fg-secondary">
            {nextPath ? 'This workspace requires a second step at sign-in. ' : ''}
            You will enter a code from your phone when you sign in.
          </p>
        </div>
        <EnrollFlow next={nextPath} />
      </div>
    );
  }

  if (aal?.currentLevel !== 'aal2') {
    const factor = verified[0];
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-fg">Enter your code</h1>
          <p className="text-base text-fg-secondary">
            Open your authenticator app and enter the 6-digit code.
          </p>
        </div>
        {factor ? <ChallengeForm factorId={factor.id} next={nextPath} /> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-fg">Two-factor authentication is on</h1>
        <p className="text-base text-fg-secondary">Your sign-ins need a code from these apps.</p>
      </div>
      <ul className="flex flex-col gap-3">
        {verified.map((f) => (
          <li
            key={f.id}
            className="flex items-center justify-between gap-3 rounded-md border border-border-subtle p-3"
          >
            <span className="text-base text-fg">{f.friendly_name ?? 'Authenticator app'}</span>
            <RemoveFactorForm factorId={f.id} />
          </li>
        ))}
      </ul>
      <Link href={nextPath ?? '/app'} className="text-sm">
        Continue
      </Link>
    </div>
  );
}
