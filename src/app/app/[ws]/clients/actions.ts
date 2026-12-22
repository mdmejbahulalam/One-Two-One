'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { CSV_IMPORT_MAX_ROWS } from '@/config/limits';
import {
  ensurePortalUser,
  portalSignInToken,
} from '@/features/workspace/invitations/portal-access';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { email } from '@/lib/adapters/email';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { ADMIN_ROLES, ALL_ROLES, type MemberRole } from '@/lib/auth/roles';
import { requireRole, requireWorkspace, type WorkspaceContext } from '@/lib/auth/session';
import { importRowRpcSchema } from '@/lib/csv/rpc';
import { intakeEmail } from '@/lib/email/templates';
import { publicEnv } from '@/lib/env';
import { AppError, type ActionResult } from '@/lib/errors';
import { uploadClientFile } from '@/lib/files/upload';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import {
  activitySchema,
  CLIENT_STATUSES,
  clientSchema,
  contactSchema,
  internalNoteSchema,
  tagNameSchema,
  type ClientStatus,
} from '@/lib/validation/clients';

const uuid = z.uuid();
const uuids = z.array(z.uuid()).min(1).max(500);

async function ctxFor(
  slug: string,
  roles: readonly MemberRole[] = ALL_ROLES,
): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, roles);
  return ctx;
}

/** Confirms the client is in this workspace and visible to the caller (RLS), else NOT_FOUND. */
async function requireClient(ctx: WorkspaceContext, clientId: string, includeTrashed = false) {
  const id = uuid.parse(clientId);
  const supabase = await createClient();
  let q = supabase
    .from('clients')
    .select('id, name, status, deleted_at')
    .eq('id', id)
    .eq('workspace_id', ctx.workspace.id);
  if (!includeTrashed) q = q.is('deleted_at', null);
  const { data } = await q.maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that client.');
  return data;
}

function clientPath(slug: string, clientId?: string, tab?: string) {
  const base = `/app/${slug}/clients`;
  if (!clientId) return base;
  return tab ? `${base}/${clientId}/${tab}` : `${base}/${clientId}`;
}

function refresh(slug: string, clientId?: string) {
  revalidatePath(clientPath(slug), 'layout');
  if (clientId) revalidatePath(clientPath(slug, clientId), 'layout');
}

// ---------- Clients ----------

export async function createClientAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const input = parseInput(clientSchema(ctx.workspace.currency), formData);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('clients')
      .insert({
        workspace_id: ctx.workspace.id,
        name: input.name,
        website: input.website,
        industry: input.industry,
        status: input.status,
        renewal_date: input.renewal_date,
        monthly_value_minor: input.monthly_value,
        currency: ctx.workspace.currency,
        created_by: ctx.user.id,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  });
  if (result.ok) {
    refresh(slug);
    redirect(clientPath(slug, result.data));
  }
  return result;
}

export async function updateClientAction(
  slug: string,
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const input = parseInput(clientSchema(ctx.workspace.currency), formData);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('clients')
      .update({
        name: input.name,
        website: input.website,
        industry: input.industry,
        status: input.status,
        renewal_date: input.renewal_date,
        monthly_value_minor: input.monthly_value,
      })
      .eq('id', clientId)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('FORBIDDEN');
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

/** Bulk or single status change. Each change is written to the timeline by a trigger. */
export async function setClientStatusAction(
  slug: string,
  clientIds: string[],
  status: string,
): Promise<ActionResult<{ updated: number }>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const ids = uuids.parse(clientIds);
    const next: ClientStatus = z.enum(CLIENT_STATUSES).parse(status);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('clients')
      .update({ status: next })
      .in('id', ids)
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .select('id');
    if (error) throw error;
    return { updated: data.length };
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Adds a tag (created on first use) to the given clients. */
export async function addTagAction(
  slug: string,
  clientIds: string[],
  tagName: string,
): Promise<ActionResult<{ tagged: number }>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const ids = uuids.parse(clientIds);
    const name = tagNameSchema.parse(tagName);
    const supabase = await createClient();
    const { data: existing } = await supabase
      .from('tags')
      .select('id')
      .eq('workspace_id', ctx.workspace.id)
      .ilike(
        'name',
        name.replace(/[%_\\]/g, (c) => `\\${c}`),
      )
      .maybeSingle();
    let tagId = existing?.id;
    if (!tagId) {
      const { data, error } = await supabase
        .from('tags')
        .insert({ workspace_id: ctx.workspace.id, name, created_by: ctx.user.id })
        .select('id')
        .single();
      if (error) throw error;
      tagId = data.id;
    }
    const { data: visible } = await supabase
      .from('clients')
      .select('id')
      .in('id', ids)
      .eq('workspace_id', ctx.workspace.id);
    const rows = (visible ?? []).map((c) => ({
      client_id: c.id,
      tag_id: tagId,
      workspace_id: ctx.workspace.id,
      created_by: ctx.user.id,
    }));
    if (rows.length) {
      const { error } = await supabase
        .from('client_tags')
        .upsert(rows, { onConflict: 'client_id,tag_id', ignoreDuplicates: true });
      if (error) throw error;
    }
    return { tagged: rows.length };
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function removeTagAction(
  slug: string,
  clientId: string,
  tagId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { error } = await supabase
      .from('client_tags')
      .delete()
      .eq('client_id', clientId)
      .eq('tag_id', uuid.parse(tagId));
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function trashClientAction(
  slug: string,
  clientId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { error } = await supabase
      .from('clients')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', clientId);
    if (error) throw error;
    return null;
  });
  if (result.ok) {
    refresh(slug);
    revalidatePath(`/app/${slug}/settings/trash`);
    redirect(clientPath(slug));
  }
  return result;
}

export async function restoreClientAction(
  slug: string,
  clientId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const client = await requireClient(ctx, clientId, true);
    if (!client.deleted_at) return null;
    const supabase = await createClient();
    const { error } = await supabase
      .from('clients')
      .update({ deleted_at: null })
      .eq('id', clientId);
    if (error) throw error;
    return null;
  });
  if (result.ok) {
    refresh(slug, clientId);
    revalidatePath(`/app/${slug}/settings/trash`);
  }
  return result;
}

/** Replaces the client's assignees (owner/admin). Only members of this workspace qualify. */
export async function setAssigneesAction(
  slug: string,
  clientId: string,
  userIds: string[],
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    await requireClient(ctx, clientId);
    const wanted = z.array(z.uuid()).max(100).parse(userIds);
    const supabase = await createClient();
    const { data: members } = await supabase
      .from('memberships')
      .select('user_id')
      .eq('workspace_id', ctx.workspace.id)
      .in('user_id', wanted.length ? wanted : ['00000000-0000-0000-0000-000000000000']);
    const valid = new Set((members ?? []).map((m) => m.user_id));
    if (wanted.some((id) => !valid.has(id))) throw new AppError('VALIDATION', 'Pick team members.');
    const { data: current } = await supabase
      .from('client_assignments')
      .select('user_id')
      .eq('client_id', clientId);
    const have = new Set((current ?? []).map((a) => a.user_id));
    const toRemove = [...have].filter((id) => !valid.has(id));
    const toAdd = [...valid].filter((id) => !have.has(id));
    if (toRemove.length) {
      const { error } = await supabase
        .from('client_assignments')
        .delete()
        .eq('client_id', clientId)
        .in('user_id', toRemove);
      if (error) throw error;
    }
    if (toAdd.length) {
      const { error } = await supabase.from('client_assignments').insert(
        toAdd.map((user_id) => ({
          client_id: clientId,
          user_id,
          workspace_id: ctx.workspace.id,
          created_by: ctx.user.id,
        })),
      );
      if (error) throw error;
    }
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

// ---------- Contacts ----------

export async function saveContactAction(
  slug: string,
  clientId: string,
  contactId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const input = parseInput(contactSchema, formData);
    const supabase = await createClient();
    if (contactId) {
      const { data, error } = await supabase
        .from('contacts')
        .update(input)
        .eq('id', uuid.parse(contactId))
        .eq('client_id', clientId)
        .select('id');
      if (error) throw error;
      if (data.length === 0) throw new AppError('NOT_FOUND');
    } else {
      const { data, error } = await supabase
        .from('contacts')
        .insert({
          ...input,
          client_id: clientId,
          workspace_id: ctx.workspace.id,
          created_by: ctx.user.id,
        })
        .select('id')
        .single();
      if (error) throw error;
      // The first contact becomes the decision maker.
      await supabase
        .from('clients')
        .update({ decision_maker_contact_id: data.id })
        .eq('id', clientId)
        .is('decision_maker_contact_id', null);
    }
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function setDecisionMakerAction(
  slug: string,
  clientId: string,
  contactId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('clients')
      .update({ decision_maker_contact_id: uuid.parse(contactId) })
      .eq('id', clientId)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('FORBIDDEN');
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function deleteContactAction(
  slug: string,
  clientId: string,
  contactId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const id = uuid.parse(contactId);
    const supabase = await createClient();
    await supabase
      .from('clients')
      .update({ decision_maker_contact_id: null })
      .eq('id', clientId)
      .eq('decision_maker_contact_id', id);
    const { error } = await supabase
      .from('contacts')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('client_id', clientId);
    if (error) throw error;
    // Removing a contact also ends their portal access.
    await supabase
      .from('portal_access')
      .update({ revoked_at: new Date().toISOString() })
      .eq('contact_id', id)
      .is('revoked_at', null);
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

// ---------- Timeline and notes ----------

export async function addActivityAction(
  slug: string,
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const input = parseInput(activitySchema, formData);
    const supabase = await createClient();
    const { error } = await supabase.from('activities').insert({
      client_id: clientId,
      workspace_id: ctx.workspace.id,
      kind: input.kind,
      subject: input.subject,
      body: input.body,
      occurred_at: input.occurred_at ?? new Date().toISOString(),
      source: 'app',
      visibility: 'internal',
      actor_id: ctx.user.id,
      actor_kind: 'member',
      created_by: ctx.user.id,
    });
    if (error) throw error;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function addInternalNoteAction(
  slug: string,
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const input = parseInput(internalNoteSchema, formData);
    const supabase = await createClient();
    const { error } = await supabase.from('internal_notes').insert({
      client_id: clientId,
      workspace_id: ctx.workspace.id,
      body: input.body,
      author_id: ctx.user.id,
    });
    if (error) throw error;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

// ---------- CSV import ----------

export async function importClientsAction(
  slug: string,
  rows: unknown,
): Promise<ActionResult<{ created: number; skipped: { row: number; reason: string }[] }>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const parsed = z.array(importRowRpcSchema).min(1).max(CSV_IMPORT_MAX_ROWS).safeParse(rows);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION',
        `Import between 1 and ${String(CSV_IMPORT_MAX_ROWS)} valid rows.`,
      );
    }
    await enforceRateLimit('csvImport', [await clientIp(), ctx.user.id]);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('import_clients', {
      p_workspace: ctx.workspace.id,
      p_rows: parsed.data,
    });
    if (error) throw error;
    return z
      .object({
        created: z.number(),
        skipped: z.array(z.object({ row: z.number(), reason: z.string() })),
      })
      .parse(data);
  });
  if (result.ok) refresh(slug);
  return result;
}

// ---------- Onboarding on a client ----------

/**
 * Sends an intake form to a contact: opens (or reuses) a draft response, makes sure the
 * contact has portal access, and emails a one-time sign-in link to the portal.
 */
export async function sendIntakeAction(
  slug: string,
  clientId: string,
  contactId: string,
  formId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    // RLS-scoped reads: the contact and form must be visible to this member.
    const { data: contact } = await supabase
      .from('contacts')
      .select('id, full_name, email')
      .eq('id', uuid.parse(contactId))
      .eq('client_id', clientId)
      .is('deleted_at', null)
      .maybeSingle();
    if (!contact) throw new AppError('NOT_FOUND', 'We could not find that contact.');
    if (!contact.email) {
      throw new AppError('VALIDATION', 'Add an email address to this contact first.');
    }
    const { data: form } = await supabase
      .from('intake_forms')
      .select('id, name, version')
      .eq('id', uuid.parse(formId))
      .eq('workspace_id', ctx.workspace.id)
      .is('archived_at', null)
      .maybeSingle();
    if (!form) throw new AppError('NOT_FOUND', 'We could not find that form.');
    const { count } = await supabase
      .from('intake_form_fields')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', form.id)
      .eq('version', form.version);
    if (!count) throw new AppError('VALIDATION', 'Add fields to this form before sending it.');

    await enforceRateLimit('invite', [await clientIp(), ctx.user.id]);

    const { data: existing } = await supabase
      .from('form_responses')
      .select('id')
      .eq('client_id', clientId)
      .eq('form_id', form.id)
      .eq('contact_id', contact.id)
      .eq('status', 'draft')
      .maybeSingle();
    if (!existing) {
      const { error } = await supabase.from('form_responses').insert({
        client_id: clientId,
        workspace_id: ctx.workspace.id,
        form_id: form.id,
        form_version: form.version,
        contact_id: contact.id,
        created_by: ctx.user.id,
      });
      if (error) throw error;
    }

    const userId = await ensurePortalUser(contact.email, contact.full_name);
    const now = new Date().toISOString();
    const { data: access } = await supabase
      .from('portal_access')
      .select('id')
      .eq('contact_id', contact.id)
      .maybeSingle();
    const { error: accessError } = access
      ? await supabase
          .from('portal_access')
          .update({ user_id: userId, revoked_at: null, invited_at: now })
          .eq('id', access.id)
      : await supabase.from('portal_access').insert({
          client_id: clientId,
          workspace_id: ctx.workspace.id,
          contact_id: contact.id,
          user_id: userId,
          invited_at: now,
          created_by: ctx.user.id,
        });
    if (accessError) throw accessError;

    const tokenHash = await portalSignInToken(contact.email);
    const url = new URL('/auth/confirm', publicEnv().NEXT_PUBLIC_APP_URL);
    url.searchParams.set('token_hash', tokenHash);
    url.searchParams.set('type', 'magiclink');
    url.searchParams.set('next', `/portal/${ctx.workspace.slug}`);
    await email().send({
      ...intakeEmail({
        to: contact.email,
        contactName: contact.full_name,
        workspaceName: ctx.workspace.name,
        formName: form.name,
        url: url.toString(),
      }),
      idempotencyKey: `intake:${form.id}:${contact.id}:${now}`,
    });
    await supabase.from('activities').insert({
      client_id: clientId,
      workspace_id: ctx.workspace.id,
      kind: 'email',
      subject: `Intake form sent: ${form.name}`,
      body: `Sent to ${contact.full_name}.`,
      source: 'app',
      visibility: 'internal',
      actor_id: ctx.user.id,
      actor_kind: 'member',
      created_by: ctx.user.id,
    });
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function applyChecklistTemplateAction(
  slug: string,
  clientId: string,
  templateId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { error } = await supabase.rpc('apply_checklist_template', {
      p_client: clientId,
      p_template: uuid.parse(templateId),
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

const checklistItemPatch = z.strictObject({
  done: z.boolean().optional(),
  owner_id: z.uuid().nullable().optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export async function updateChecklistItemAction(
  slug: string,
  clientId: string,
  itemId: string,
  patch: z.input<typeof checklistItemPatch>,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const p = checklistItemPatch.parse(patch);
    const supabase = await createClient();
    if (p.owner_id) {
      const { data: m } = await supabase
        .from('memberships')
        .select('user_id')
        .eq('workspace_id', ctx.workspace.id)
        .eq('user_id', p.owner_id)
        .maybeSingle();
      if (!m) throw new AppError('VALIDATION', 'Pick a team member.');
    }
    const update: { done_at?: string | null; owner_id?: string | null; due_date?: string | null } =
      {};
    if (p.done !== undefined) update.done_at = p.done ? new Date().toISOString() : null;
    if (p.owner_id !== undefined) update.owner_id = p.owner_id;
    if (p.due_date !== undefined) update.due_date = p.due_date;
    const { data, error } = await supabase
      .from('checklist_items')
      .update(update)
      .eq('id', uuid.parse(itemId))
      .eq('client_id', clientId)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

const fileRequestSchema = z.strictObject({
  title: z.string().trim().min(1, 'Say what you need.').max(200),
  description: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => v || null),
  due_date: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null)
    .pipe(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date as YYYY-MM-DD.')
        .nullable(),
    ),
});

export async function createFileRequestAction(
  slug: string,
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const input = parseInput(fileRequestSchema, formData);
    const supabase = await createClient();
    const { error } = await supabase.from('file_requests').insert({
      ...input,
      client_id: clientId,
      workspace_id: ctx.workspace.id,
      requested_by: ctx.user.id,
    });
    if (error) throw error;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function cancelFileRequestAction(
  slug: string,
  clientId: string,
  requestId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('file_requests')
      .update({ status: 'cancelled' })
      .eq('id', uuid.parse(requestId))
      .eq('client_id', clientId)
      .eq('status', 'open')
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

// ---------- Files ----------

export async function uploadClientFileAction(
  slug: string,
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const file = formData.get('file');
    if (!(file instanceof File)) throw new AppError('VALIDATION', 'Choose a file to upload.');
    const visibility = formData.get('visibility') === 'client' ? 'client' : 'internal';
    await enforceRateLimit('fileUpload', [await clientIp(), ctx.user.id]);
    await uploadClientFile({
      supabase: await createClient(),
      workspaceId: ctx.workspace.id,
      clientId,
      file,
      visibility,
      uploader: { id: ctx.user.id, kind: 'member' },
    });
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}

export async function deleteClientFileAction(
  slug: string,
  clientId: string,
  fileId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    await requireClient(ctx, clientId);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('files')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', uuid.parse(fileId))
      .eq('client_id', clientId)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug, clientId);
  return result;
}
