'use server';

import { redirect } from 'next/navigation';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { audit } from '@/lib/audit';
import { getUser } from '@/lib/auth/session';
import { publicEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { safeNextPath } from '@/lib/redirect';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import {
  newPasswordSchema,
  resetRequestSchema,
  signInSchema,
  signUpSchema,
} from '@/lib/validation/auth';

function callbackUrl(next: string): string {
  const url = new URL('/auth/callback', publicEnv().NEXT_PUBLIC_APP_URL);
  url.searchParams.set('next', next);
  return url.toString();
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let destination = '/app';
  const result = await runAction(async () => {
    const input = parseInput(signInSchema, formData);
    await enforceRateLimit('signIn', [await clientIp(), input.email]);
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    if (error) {
      await audit({ action: 'auth.sign_in_failed', actorId: null, after: { email: input.email } });
      if (error.code === 'email_not_confirmed') {
        throw new AppError('VALIDATION', 'Confirm your email first: open the link we sent you.');
      }
      throw new AppError('UNAUTHENTICATED', 'Email or password is incorrect.');
    }
    await audit({ action: 'auth.sign_in', actorId: data.user.id });
    const next = safeNextPath(input.next);
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    destination =
      aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2'
        ? `/mfa?next=${encodeURIComponent(next)}`
        : next;
  });
  if (result.ok) redirect(destination);
  return result;
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await runAction(async () => {
    const input = parseInput(signUpSchema, formData);
    await enforceRateLimit('signUp', [await clientIp()]);
    const supabase = await createClient();
    const next = safeNextPath(input.next, '/onboarding/workspace');
    const { error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { emailRedirectTo: callbackUrl(next), data: { full_name: input.fullName } },
    });
    if (error) {
      if (error.code === 'weak_password') {
        throw new AppError('VALIDATION', 'Choose a stronger password.', {
          password: ['Choose a stronger password.'],
        });
      }
      if (error.code === 'over_email_send_rate_limit') throw new AppError('RATE_LIMITED');
      throw new AppError(
        'VALIDATION',
        'We could not create that account. Check the details and try again.',
      );
    }
  });
  // Same response whether or not the address already has an account (no enumeration).
  if (result.ok) redirect('/verify');
  return result;
}

export async function requestPasswordResetAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(async () => {
    const input = parseInput(resetRequestSchema, formData);
    await enforceRateLimit('signIn', [await clientIp(), input.email]);
    const supabase = await createClient();
    // The result is ignored on purpose: the reply is identical for unknown addresses.
    await supabase.auth.resetPasswordForEmail(input.email, {
      redirectTo: callbackUrl('/reset-password/update'),
    });
  });
}

export async function updatePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const user = await getUser();
    if (!user) throw new AppError('UNAUTHENTICATED');
    const input = parseInput(newPasswordSchema, formData);
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password: input.password });
    if (error) {
      if (error.code === 'same_password') {
        throw new AppError('VALIDATION', 'Choose a password you have not used here before.');
      }
      if (error.code === 'reauthentication_needed' || error.code === 'insufficient_aal') {
        throw new AppError('MFA_REQUIRED');
      }
      throw new AppError('VALIDATION', 'Choose a stronger password.', {
        password: ['Choose a stronger password.'],
      });
    }
  });
  if (result.ok) redirect('/app');
  return result;
}

export async function signOutAction(): Promise<void> {
  const user = await getUser();
  const supabase = await createClient();
  await supabase.auth.signOut();
  if (user) await audit({ action: 'auth.sign_out', actorId: user.id });
  redirect('/login');
}
