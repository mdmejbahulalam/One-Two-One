'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { fieldErrorsOf, parseInput, runAction, type FormState } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace, type WorkspaceContext } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import {
  checklistTemplateSchema,
  formFieldsSchema,
  formMetaSchema,
} from '@/lib/validation/onboarding';

const uuid = z.uuid();

async function adminCtx(slug: string): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, ADMIN_ROLES);
  return ctx;
}

function base(slug: string) {
  return `/app/${slug}/onboarding`;
}

// ---------- Intake forms ----------

export async function createFormAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await adminCtx(slug);
    const input = parseInput(formMetaSchema, formData);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('intake_forms')
      .insert({ ...input, workspace_id: ctx.workspace.id, created_by: ctx.user.id })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  });
  if (result.ok) {
    revalidatePath(`${base(slug)}/forms`);
    redirect(`${base(slug)}/forms/${result.data}/builder`);
  }
  return result;
}

/**
 * Saves the form's name and publishes its fields. A version that already has answers is
 * never changed: the database starts a new version (responses keep theirs).
 */
export async function saveFormAction(
  slug: string,
  formId: string,
  input: { name: string; description: string; fields: unknown },
): Promise<ActionResult<{ version: number }>> {
  const result = await runAction(async () => {
    const ctx = await adminCtx(slug);
    const id = uuid.parse(formId);
    const meta = parseInput(formMetaSchema, { name: input.name, description: input.description });
    const parsed = formFieldsSchema.safeParse(input.fields);
    if (!parsed.success) {
      const errors = fieldErrorsOf(parsed.error);
      throw new AppError('VALIDATION', Object.values(errors)[0]?.[0], errors);
    }
    const supabase = await createClient();
    const { data: updated, error: metaError } = await supabase
      .from('intake_forms')
      .update(meta)
      .eq('id', id)
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (metaError) throw metaError;
    if (updated.length === 0) throw new AppError('NOT_FOUND');
    const { data: version, error } = await supabase.rpc('publish_form_version', {
      p_form: id,
      p_fields: parsed.data,
    });
    if (error) throw error;
    return { version };
  });
  if (result.ok) revalidatePath(`${base(slug)}/forms`, 'layout');
  return result;
}

export async function setFormArchivedAction(
  slug: string,
  formId: string,
  archived: boolean,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminCtx(slug);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('intake_forms')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', uuid.parse(formId))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) revalidatePath(`${base(slug)}/forms`);
  return result;
}

// ---------- Checklist templates ----------

export async function saveChecklistTemplateAction(
  slug: string,
  templateId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const result = await runAction(async () => {
    const ctx = await adminCtx(slug);
    const parsed = checklistTemplateSchema.safeParse(input);
    if (!parsed.success) {
      const errors = fieldErrorsOf(parsed.error);
      throw new AppError('VALIDATION', Object.values(errors)[0]?.[0], errors);
    }
    const items = parsed.data.items.map((i) =>
      i.offset_days === null
        ? { title: i.title, required: i.required }
        : { title: i.title, required: i.required, offset_days: i.offset_days },
    );
    const supabase = await createClient();
    if (templateId) {
      const { data, error } = await supabase
        .from('checklist_templates')
        .update({ name: parsed.data.name, items })
        .eq('id', uuid.parse(templateId))
        .eq('workspace_id', ctx.workspace.id)
        .select('id');
      if (error) throw error;
      const row = data[0];
      if (!row) throw new AppError('NOT_FOUND');
      return { id: row.id };
    }
    const { data, error } = await supabase
      .from('checklist_templates')
      .insert({
        name: parsed.data.name,
        items,
        workspace_id: ctx.workspace.id,
        created_by: ctx.user.id,
      })
      .select('id')
      .single();
    if (error) throw error;
    return { id: data.id };
  });
  if (result.ok) revalidatePath(`${base(slug)}/checklists`);
  return result;
}

export async function deleteChecklistTemplateAction(
  slug: string,
  templateId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminCtx(slug);
    const supabase = await createClient();
    // Checklists already applied to clients keep their items (template_id is set null).
    const { data, error } = await supabase
      .from('checklist_templates')
      .delete()
      .eq('id', uuid.parse(templateId))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (data.length === 0) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) revalidatePath(`${base(slug)}/checklists`);
  return result;
}
