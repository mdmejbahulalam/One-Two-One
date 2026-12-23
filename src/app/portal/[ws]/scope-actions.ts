'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requirePortal } from '@/features/portal/session';
import { parseInput, runAction } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { AppError, type ActionResult } from '@/lib/errors';
import { uploadClientFile } from '@/lib/files/upload';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import type { TablesInsert } from '@/lib/supabase/types';
import {
  decisionSchema,
  messageSchema,
  portalChangeRequestSchema,
  preferencesSchema,
} from '@/lib/validation/scope';

const uuid = z.uuid();

/** Ids from the URL must parse; anything else is "not found", never a different error. */
function idOf(value: string): string {
  const r = uuid.safeParse(value);
  if (!r.success) throw new AppError('NOT_FOUND');
  return r.data;
}

/**
 * Approve a deliverable or request changes. The database function checks that the
 * caller is this client's portal user and records the append-only approval.
 */
export async function decideDeliverableAction(
  slug: string,
  deliverableId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    await requirePortal(slug);
    const input = parseInput(decisionSchema, form);
    if (input.decision === 'rejected') throw new AppError('VALIDATION');
    const supabase = await createClient();
    const { error } = await supabase.rpc('decide_deliverable', {
      p_deliverable: idOf(deliverableId),
      p_decision: input.decision,
      p_comment: input.comment,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

export async function decideChangeRequestAction(
  slug: string,
  changeRequestId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    await requirePortal(slug);
    const input = parseInput(decisionSchema, form);
    if (input.decision === 'changes_requested') throw new AppError('VALIDATION');
    const supabase = await createClient();
    const { error } = await supabase.rpc('decide_change_request', {
      p_change_request: idOf(changeRequestId),
      p_decision: input.decision,
      p_comment: input.comment,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

export async function withdrawChangeRequestAction(
  slug: string,
  changeRequestId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    await requirePortal(slug);
    const supabase = await createClient();
    const { error } = await supabase.rpc('withdraw_change_request', {
      p_change_request: idOf(changeRequestId),
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

/** The client describes a change; the team adds the fee and date impact. */
export async function raiseChangeRequestAction(
  slug: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requirePortal(slug);
    const input = parseInput(portalChangeRequestSchema, form);
    await enforceRateLimit('portalComment', [await clientIp(), ctx.user.id]);
    const supabase = await createClient();
    // No number: the trigger assigns CR-#### only when it is null, and copies the
    // workspace from the client.
    const row: Omit<TablesInsert<'change_requests'>, 'number'> = {
      workspace_id: ctx.workspace.id,
      client_id: ctx.client.id,
      title: input.title,
      description: input.description,
      project_id: input.project_id,
      requested_by_kind: 'client',
      requested_by: ctx.user.id,
    };
    const { error } = await supabase
      .from('change_requests')
      .insert(row as TablesInsert<'change_requests'>);
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}`, 'layout');
  return result;
}

/** Client messages are always client-visible; RLS rejects anything else. */
export async function postPortalMessageAction(
  slug: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requirePortal(slug);
    const input = parseInput(messageSchema, form);
    await enforceRateLimit('portalComment', [await clientIp(), ctx.user.id]);
    const supabase = await createClient();
    const { error } = await supabase.from('messages').insert({
      workspace_id: ctx.workspace.id,
      client_id: ctx.client.id,
      project_id: input.project_id,
      parent_id: input.parent_id,
      author_id: ctx.user.id,
      author_kind: 'client',
      body: input.body,
      visibility: 'client',
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/portal/${slug}/messages`);
  return result;
}

export async function uploadPortalFileAction(
  slug: string,
  form: FormData,
): Promise<ActionResult<{ id: string }>> {
  const result = await runAction(async () => {
    const ctx = await requirePortal(slug);
    const file = form.get('file');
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
    return { id };
  });
  if (result.ok) revalidatePath(`/portal/${slug}/files`);
  return result;
}

/** A portal user's own notification preferences (RLS: user_id = auth.uid()). */
export async function savePortalPreferencesAction(
  slug: string,
  prefs: Record<string, string>,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    const ctx = await requirePortal(slug);
    const parsed = preferencesSchema.safeParse(prefs);
    if (!parsed.success) throw new AppError('VALIDATION');
    const rows = Object.entries(parsed.data).map(([event, channel]) => ({
      workspace_id: ctx.workspace.id,
      user_id: ctx.user.id,
      event,
      channel,
    }));
    if (rows.length === 0) return null;
    const supabase = await createClient();
    const { error } = await supabase
      .from('notification_preferences')
      .upsert(rows, { onConflict: 'workspace_id,user_id,event' });
    if (error) throw error;
    return null;
  });
}
