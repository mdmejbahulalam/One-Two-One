'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { requireRecentMfa, requireRole, requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import type { TablesInsert } from '@/lib/supabase/types';
import { changeRequestSchema, decisionSchema, messageSchema } from '@/lib/validation/scope';

const uuid = z.uuid();
function idOf(value: string): string {
  const r = uuid.safeParse(value);
  if (!r.success) throw new AppError('NOT_FOUND');
  return r.data;
}

function refresh(slug: string) {
  revalidatePath(`/app/${slug}`, 'layout');
}

/** Team raises a change request (RLS: members with access to the client). */
export async function createChangeRequestAction(
  slug: string,
  clientId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const input = parseInput(changeRequestSchema(ctx.workspace.currency), form);
    const supabase = await createClient();
    // No number: the trigger assigns CR-#### only when it is null.
    const row: Omit<TablesInsert<'change_requests'>, 'number'> = {
      workspace_id: ctx.workspace.id,
      client_id: idOf(clientId),
      title: input.title,
      description: input.description,
      fee_delta_minor: input.fee_delta,
      date_delta_days: input.date_delta,
      currency: ctx.workspace.currency,
      project_id: input.project_id,
      milestone_id: input.milestone_id,
      invoice_on_approval: input.invoice_on_approval,
      requested_by_kind: 'team',
      requested_by: ctx.user.id,
    };
    const { error } = await supabase
      .from('change_requests')
      .insert(row as TablesInsert<'change_requests'>);
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/**
 * Edit an open change request's wording and impact, e.g. pricing a request the client
 * raised. Decided requests are locked by the database.
 */
export async function updateChangeRequestAction(
  slug: string,
  changeRequestId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const input = parseInput(changeRequestSchema(ctx.workspace.currency), form);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('change_requests')
      .update({
        title: input.title,
        description: input.description,
        fee_delta_minor: input.fee_delta,
        date_delta_days: input.date_delta,
        project_id: input.project_id,
        milestone_id: input.milestone_id,
        invoice_on_approval: input.invoice_on_approval,
      })
      .eq('id', idOf(changeRequestId))
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'open')
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function withdrawTeamChangeRequestAction(
  slug: string,
  changeRequestId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    await requireWorkspace(slug);
    const supabase = await createClient();
    const { error } = await supabase.rpc('withdraw_change_request', {
      p_change_request: idOf(changeRequestId),
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Owner/admin records the client's decision on their behalf (reason required, AAL2). */
export async function decideOnBehalfAction(
  slug: string,
  subject: 'deliverable' | 'change',
  id: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ['owner', 'admin']);
    requireRecentMfa(ctx);
    const input = parseInput(decisionSchema, form);
    if (input.reason === '') {
      throw new AppError('VALIDATION', undefined, {
        reason: ['Say how the client decided (for example "approved by email on 3 March").'],
      });
    }
    const supabase = await createClient();
    if (subject === 'deliverable') {
      if (input.decision === 'rejected') throw new AppError('VALIDATION');
      const { error } = await supabase.rpc('decide_deliverable', {
        p_deliverable: idOf(id),
        p_decision: input.decision,
        p_comment: input.comment,
        p_reason: input.reason,
      });
      if (error) throw error;
    } else {
      if (input.decision === 'changes_requested') throw new AppError('VALIDATION');
      const { error } = await supabase.rpc('decide_change_request', {
        p_change_request: idOf(id),
        p_decision: input.decision,
        p_comment: input.comment,
        p_reason: input.reason,
      });
      if (error) throw error;
    }
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Team message: to the client, or an internal note the portal never receives. */
export async function postTeamMessageAction(
  slug: string,
  clientId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const input = parseInput(messageSchema, form);
    const supabase = await createClient();
    const { error } = await supabase.from('messages').insert({
      workspace_id: ctx.workspace.id,
      client_id: idOf(clientId),
      project_id: input.project_id,
      parent_id: input.parent_id,
      author_id: ctx.user.id,
      author_kind: 'member',
      body: input.body,
      visibility: input.visibility,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}
