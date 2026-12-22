'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requirePortal } from '@/features/portal/session';
import { runAction } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { AppError, type ActionResult } from '@/lib/errors';
import { uploadClientFile } from '@/lib/files/upload';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';

const uuid = z.uuid();
const answersSchema = z.record(z.uuid(), z.unknown());

/**
 * Autosave (submit = false) and submit for an intake response. The database function checks
 * that the caller is this client's portal user, that every key is a field of the answered
 * version, that file answers are this client's files, and required fields on submit.
 */
export async function saveResponseAction(
  slug: string,
  responseId: string,
  answers: unknown,
  submit: boolean,
): Promise<ActionResult<{ status: 'draft' | 'submitted' }>> {
  const result = await runAction(async () => {
    const ctx = await requirePortal(slug);
    const parsed = answersSchema.safeParse(answers);
    if (!parsed.success) throw new AppError('VALIDATION');
    const supabase = await createClient();
    const { data: response } = await supabase
      .from('form_responses')
      .select('id')
      .eq('id', uuid.parse(responseId))
      .eq('client_id', ctx.client.id)
      .maybeSingle();
    if (!response) throw new AppError('NOT_FOUND');
    const { data, error } = await supabase.rpc('save_form_response', {
      p_response: response.id,
      p_answers: parsed.data as Record<string, never>,
      p_submit: submit,
    });
    if (error) throw error;
    return { status: data };
  });
  if (result.ok && submit) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

async function portalUpload(slug: string, formData: FormData) {
  const ctx = await requirePortal(slug);
  const file = formData.get('file');
  if (!(file instanceof File)) throw new AppError('VALIDATION', 'Choose a file to upload.');
  await enforceRateLimit('fileUpload', [await clientIp(), ctx.user.id]);
  const supabase = await createClient();
  const id = await uploadClientFile({
    supabase,
    workspaceId: ctx.workspace.id,
    clientId: ctx.client.id,
    file,
    visibility: 'client',
    uploader: { id: ctx.user.id, kind: 'client' },
  });
  return { id, name: file.name, supabase };
}

/** Upload for a file-upload question; the returned id goes into the answers. */
export async function uploadAnswerFileAction(
  slug: string,
  formData: FormData,
): Promise<ActionResult<{ id: string; name: string }>> {
  return runAction(async () => {
    const { id, name } = await portalUpload(slug, formData);
    return { id, name };
  });
}

/** Upload that fulfils a file request ("please upload X"). */
export async function fulfilFileRequestAction(
  slug: string,
  requestId: string,
  formData: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const request = uuid.parse(requestId);
    const { id, supabase } = await portalUpload(slug, formData);
    const { error } = await supabase.rpc('fulfil_file_request', {
      p_request: request,
      p_file: id,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}
