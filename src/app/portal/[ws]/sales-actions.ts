'use server';

import { captureError } from '@/lib/adapters/errors';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { storeSignedPdf } from '@/features/contracts/signed-pdf';
import { requirePortal } from '@/features/portal/session';
import { parseInput, runAction } from '@/lib/actions';
import { AppError, type ActionResult } from '@/lib/errors';
import { clientIp, userAgent } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import { signSchema } from '@/lib/validation/sales';

const uuid = z.uuid();

/** Called by the proposal page after it renders (a POST, so viewing never changes state on GET). */
export async function markProposalViewedAction(
  slug: string,
  proposalId: string,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    await requirePortal(slug);
    const supabase = await createClient();
    const { error } = await supabase.rpc('mark_proposal_viewed', {
      p_proposal: uuid.parse(proposalId),
    });
    if (error) throw error;
    return null;
  });
}

/** The client accepts: the database freezes the proposal into a contract, then we open it to sign. */
export async function acceptProposalAction(
  slug: string,
  proposalId: string,
): Promise<ActionResult<never>> {
  return runAction(async () => {
    const ctx = await requirePortal(slug);
    const supabase = await createClient();
    const { data: contractId, error } = await supabase.rpc('accept_proposal', {
      p_proposal: uuid.parse(proposalId),
    });
    if (error) throw error;
    revalidatePath(`/portal/${ctx.workspace.slug}`);
    redirect(`/portal/${ctx.workspace.slug}/contracts/${contractId}`);
  });
}

/**
 * Typed-name e-signature. The database stores server time, the exact consent text and the
 * body hash; IP is the first x-forwarded-for hop and the user agent comes from this request.
 * The signed PDF is then rendered and stored as the signer.
 */
export async function signContractAction(
  slug: string,
  contractId: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requirePortal(slug);
    const data = parseInput(signSchema, form);
    const supabase = await createClient();
    const id = uuid.parse(contractId);
    const { data: consent, error: consentError } = await supabase.rpc('signing_consent_text', {
      p_contract: id,
    });
    if (consentError || !consent)
      throw new AppError('NOT_FOUND', 'We could not find that contract.');
    const { error } = await supabase.rpc('sign_contract', {
      p_contract: id,
      p_name: data.name,
      p_consent: consent,
      p_ip: (await clientIp()) ?? '',
      p_user_agent: (await userAgent()) ?? '',
    });
    if (error) throw error;
    try {
      await storeSignedPdf({
        workspaceId: ctx.workspace.id,
        timeZone: ctx.workspace.timezone,
        contractId: id,
        uploader: { id: ctx.user.id, kind: 'client' },
      });
    } catch (err) {
      // The signature is recorded either way; the agency can re-create the PDF.
      await captureError(err, { where: 'contract.pdf' });
    }
    return null;
  });
  if (result.ok) {
    revalidatePath(`/portal/${slug}/contracts/${contractId}`);
    revalidatePath(`/portal/${slug}`);
  }
  return result;
}
