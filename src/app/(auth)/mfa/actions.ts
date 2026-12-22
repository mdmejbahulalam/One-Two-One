'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { audit } from '@/lib/audit';
import { getUser } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';
import { totpCodeSchema } from '@/lib/validation/auth';

const verifySchema = z.strictObject({
  factorId: z.uuid(),
  code: totpCodeSchema,
  next: z.string().max(512).optional(),
});

async function signedInClient() {
  const user = await getUser();
  if (!user) throw new AppError('UNAUTHENTICATED');
  return { user, supabase: await createClient() };
}

export interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

/** Starts TOTP enrolment; abandoned unverified factors are removed first. */
export async function startEnrollmentAction(): Promise<ActionResult<Enrollment>> {
  return runAction(async () => {
    const { supabase } = await signedInClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
    });
    if (error) throw new AppError('CONFLICT', 'Could not start set-up. Try again.');
    return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
  });
}

/** Verifies a TOTP code: completes enrolment, or upgrades this session to AAL2. */
export async function verifyCodeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let destination = '/app';
  const result = await runAction(async () => {
    const { user, supabase } = await signedInClient();
    const input = parseInput(verifySchema, formData);
    await enforceRateLimit('signIn', [user.id]);
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.all.find((f) => f.id === input.factorId);
    if (!factor) throw new AppError('NOT_FOUND');
    const wasEnrolment = factor.status === 'unverified';
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: input.factorId,
      code: input.code,
    });
    if (error) {
      throw new AppError(
        'VALIDATION',
        'That code did not work. Check the time on your device and try again.',
        {
          code: ['That code did not work.'],
        },
      );
    }
    if (wasEnrolment) {
      await audit({
        action: 'auth.mfa_enrolled',
        actorId: user.id,
        entityType: 'mfa_factor',
        entityId: factor.id,
      });
    }
    destination = safeNextPath(input.next);
  });
  if (result.ok) redirect(destination);
  return result;
}

/** Removes a verified factor. Needs an AAL2 session (enforced by Supabase Auth too). */
export async function removeFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await runAction(async () => {
    const { user, supabase } = await signedInClient();
    const { factorId } = parseInput(z.strictObject({ factorId: z.uuid() }), formData);
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== 'aal2') throw new AppError('MFA_REQUIRED');
    const { data: memberships } = await supabase
      .from('memberships')
      .select('workspace:workspaces!inner(name, require_mfa)')
      .eq('user_id', user.id);
    const blocking = (memberships ?? []).find((m) => m.workspace.require_mfa);
    if (blocking) {
      throw new AppError(
        'CONFLICT',
        `${blocking.workspace.name} requires two-factor authentication, so it cannot be turned off.`,
      );
    }
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) throw new AppError('CONFLICT', 'Could not remove the authenticator. Try again.');
    await audit({
      action: 'auth.mfa_removed',
      actorId: user.id,
      entityType: 'mfa_factor',
      entityId: factorId,
    });
  });
  if (result.ok) redirect('/mfa');
  return result;
}
