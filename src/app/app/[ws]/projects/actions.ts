'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { ADMIN_ROLES, ALL_ROLES, type MemberRole } from '@/lib/auth/roles';
import { requireRole, requireWorkspace, type WorkspaceContext } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { uploadClientFile } from '@/lib/files/upload';
import { projectTemplateBodySchema, TASK_STATUSES } from '@/lib/projects/schedule';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import {
  checklistSchema,
  commentSchema,
  deliverableSchema,
  milestoneSchema,
  newProjectSchema,
  newTaskSchema,
  projectSchema,
  reviewSchema,
  taskPatchSchema,
} from '@/lib/validation/delivery';

const uuid = z.uuid();

async function ctxFor(
  slug: string,
  roles: readonly MemberRole[] = ALL_ROLES,
): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, roles);
  return ctx;
}

/** The project in this workspace as the caller sees it (RLS), else NOT_FOUND. */
async function loadProject(ctx: WorkspaceContext, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('projects')
    .select('id, client_id')
    .eq('id', uuid.parse(id))
    .eq('workspace_id', ctx.workspace.id)
    .is('deleted_at', null)
    .maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that project.');
  return data;
}

async function loadTask(ctx: WorkspaceContext, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('tasks')
    .select('id, project_id, client_id')
    .eq('id', uuid.parse(id))
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that task.');
  return data;
}

function refreshProject(slug: string, projectId: string) {
  revalidatePath(`/app/${slug}/projects/${projectId}`, 'layout');
  revalidatePath(`/app/${slug}/projects`);
  revalidatePath(`/app/${slug}/tasks`);
}

// ----------------------------------------------------------------- projects ----

export async function createProjectAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<never>> {
  return runAction(async () => {
    const ctx = await ctxFor(slug);
    const data = parseInput(newProjectSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    let id: string;
    if (data.template_id) {
      const { data: created, error } = await supabase.rpc('create_project_from_template', {
        p_client: data.client_id,
        p_template: data.template_id,
        p_name: data.name,
        p_start: data.start_date,
      });
      if (error) throw error;
      id = created;
    } else {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('id', data.client_id)
        .eq('workspace_id', ctx.workspace.id)
        .is('deleted_at', null)
        .maybeSingle();
      if (!client) throw new AppError('NOT_FOUND', 'We could not find that client.');
      const { data: created, error } = await supabase
        .from('projects')
        .insert({
          workspace_id: ctx.workspace.id,
          client_id: client.id,
          name: data.name,
          status: 'active',
          start_date: data.start_date,
          currency: ctx.workspace.currency,
          created_by: ctx.user.id,
        })
        .select('id')
        .single();
      if (error) throw error;
      id = created.id;
    }
    revalidatePath(`/app/${slug}/projects`);
    redirect(`/app/${slug}/projects/${id}`);
  });
}

export async function updateProjectAction(
  slug: string,
  id: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const project = await loadProject(ctx, id);
    const data = parseInput(
      projectSchema(ctx.workspace.currency),
      input as Record<string, unknown>,
    );
    const supabase = await createClient();
    const { error } = await supabase
      .from('projects')
      .update({
        name: data.name,
        description: data.description || null,
        status: data.status,
        start_date: data.start_date,
        end_date: data.end_date,
        budget_minor: data.budget,
      })
      .eq('id', project.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, id);
  return result;
}

// --------------------------------------------------------------- milestones ----

export async function addMilestoneAction(
  slug: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const project = await loadProject(ctx, projectId);
    const data = parseInput(milestoneSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { count } = await supabase
      .from('milestones')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', project.id);
    const { error } = await supabase.from('milestones').insert({
      workspace_id: ctx.workspace.id,
      client_id: project.client_id,
      project_id: project.id,
      title: data.title,
      due_date: data.due_date,
      visibility: data.visibility,
      position: (count ?? 0) + 1,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

// -------------------------------------------------------------------- tasks ----

export async function createTaskAction(
  slug: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const project = await loadProject(ctx, projectId);
    const data = parseInput(newTaskSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { data: last } = await supabase
      .from('tasks')
      .select('position')
      .eq('project_id', project.id)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from('tasks').insert({
      workspace_id: ctx.workspace.id,
      client_id: project.client_id,
      project_id: project.id,
      milestone_id: data.milestone_id,
      title: data.title,
      position: (last?.position ?? 0) + 1,
      created_by: ctx.user.id,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

export async function updateTaskAction(
  slug: string,
  taskId: string,
  patch: unknown,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    projectId = task.project_id;
    const data = parseInput(taskPatchSchema, patch as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase.from('tasks').update(data).eq('id', task.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) {
    refreshProject(slug, projectId);
    revalidatePath(`/app/${slug}/projects/${projectId}/tasks/${taskId}`);
  }
  return result;
}

const moveSchema = z.strictObject({
  status: z.enum(TASK_STATUSES),
  /** Task ids of the target column in their new order, including the moved task. */
  order: z.array(z.uuid()).min(1).max(1000),
});

/** Kanban move: sets the task's status and renumbers the target column. */
export async function moveTaskAction(
  slug: string,
  taskId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    projectId = task.project_id;
    const data = parseInput(moveSchema, input as Record<string, unknown>);
    if (!data.order.includes(task.id)) throw new AppError('VALIDATION');
    const supabase = await createClient();
    const { error } = await supabase
      .from('tasks')
      .update({ status: data.status })
      .eq('id', task.id);
    if (error) throw error;
    // Positions only matter within a column; RLS and the project filter keep this to the caller's tasks.
    for (const [n, id] of data.order.entries()) {
      const { error: posError } = await supabase
        .from('tasks')
        .update({ position: n + 1 })
        .eq('id', id)
        .eq('project_id', task.project_id);
      if (posError) throw posError;
    }
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

export async function deleteTaskAction(slug: string, taskId: string): Promise<ActionResult<never>> {
  return runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    const supabase = await createClient();
    const { error } = await supabase.from('tasks').delete().eq('id', task.id);
    if (error) throw error;
    refreshProject(slug, task.project_id);
    redirect(`/app/${slug}/projects/${task.project_id}`);
  });
}

export async function saveChecklistAction(
  slug: string,
  taskId: string,
  items: unknown,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    projectId = task.project_id;
    const parsed = checklistSchema.safeParse(items);
    if (!parsed.success) throw new AppError('VALIDATION', parsed.error.issues[0]?.message);
    const supabase = await createClient();
    const { error } = await supabase
      .from('tasks')
      .update({ checklist: parsed.data })
      .eq('id', task.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/projects/${projectId}/tasks/${taskId}`);
  return result;
}

export async function addCommentAction(
  slug: string,
  taskId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    projectId = task.project_id;
    const data = parseInput(commentSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase.from('task_comments').insert({
      workspace_id: ctx.workspace.id,
      client_id: task.client_id,
      task_id: task.id,
      author_id: ctx.user.id,
      body: data.body,
      visibility: data.visibility,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/projects/${projectId}/tasks/${taskId}`);
  return result;
}

export async function uploadAttachmentAction(
  slug: string,
  taskId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const task = await loadTask(ctx, taskId);
    projectId = task.project_id;
    const file = form.get('file');
    if (!(file instanceof File)) throw new AppError('VALIDATION', 'Choose a file to upload.');
    await enforceRateLimit('fileUpload', [await clientIp(), ctx.user.id]);
    await uploadClientFile({
      supabase: await createClient(),
      workspaceId: ctx.workspace.id,
      clientId: task.client_id,
      projectId: task.project_id,
      taskId: task.id,
      file,
      visibility: 'internal',
      uploader: { id: ctx.user.id, kind: 'member' },
    });
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/projects/${projectId}/tasks/${taskId}`);
  return result;
}

// ------------------------------------------------------------- deliverables ----

async function loadDeliverable(ctx: WorkspaceContext, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('deliverables')
    .select('id, project_id, client_id, status')
    .eq('id', uuid.parse(id))
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that deliverable.');
  return data;
}

/** Adds a deliverable with a link and/or an uploaded file, as a draft. */
export async function createDeliverableAction(
  slug: string,
  projectId: string,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const project = await loadProject(ctx, projectId);
    const data = parseInput(deliverableSchema, {
      title: form.get('title') ?? '',
      description: form.get('description') ?? '',
      url: form.get('url') ?? '',
      task_id: form.get('task_id') ?? '',
    });
    const file = form.get('file');
    const hasFile = file instanceof File && file.size > 0;
    if (!hasFile && !data.url) throw new AppError('VALIDATION', 'Add a link or upload a file.');
    const supabase = await createClient();
    let fileId: string | null = null;
    if (hasFile) {
      await enforceRateLimit('fileUpload', [await clientIp(), ctx.user.id]);
      fileId = await uploadClientFile({
        supabase,
        workspaceId: ctx.workspace.id,
        clientId: project.client_id,
        projectId: project.id,
        file,
        // Becomes visible to the client only once shared (after QC); until then team-only.
        visibility: 'internal',
        uploader: { id: ctx.user.id, kind: 'member' },
      });
    }
    const { error } = await supabase.from('deliverables').insert({
      workspace_id: ctx.workspace.id,
      client_id: project.client_id,
      project_id: project.id,
      task_id: data.task_id,
      title: data.title,
      description: data.description || null,
      url: data.url,
      file_id: fileId,
      created_by: ctx.user.id,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

export async function submitForQcAction(
  slug: string,
  deliverableId: string,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const d = await loadDeliverable(ctx, deliverableId);
    projectId = d.project_id;
    const supabase = await createClient();
    const { error } = await supabase
      .from('deliverables')
      .update({ status: 'qc_pending' })
      .eq('id', d.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

export async function reviewDeliverableAction(
  slug: string,
  deliverableId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const d = await loadDeliverable(ctx, deliverableId);
    projectId = d.project_id;
    const data = parseInput(reviewSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase.rpc('review_deliverable', {
      p_deliverable: d.id,
      p_decision: data.decision,
      p_notes: data.notes,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

/** Shares a QC-passed deliverable (the database refuses anything else) and makes its file client-visible. */
export async function shareDeliverableAction(
  slug: string,
  deliverableId: string,
): Promise<ActionResult<null>> {
  let projectId = '';
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const d = await loadDeliverable(ctx, deliverableId);
    projectId = d.project_id;
    if (d.status !== 'qc_passed') {
      throw new AppError('VALIDATION', 'Only deliverables that passed QC can be shared.');
    }
    const supabase = await createClient();
    const { data: shared, error } = await supabase
      .from('deliverables')
      .update({ status: 'shared' })
      .eq('id', d.id)
      .select('file_id')
      .single();
    if (error) throw error;
    if (shared.file_id) {
      const { error: fileError } = await supabase
        .from('files')
        .update({ visibility: 'client' })
        .eq('id', shared.file_id);
      if (fileError) throw fileError;
    }
    return null;
  });
  if (result.ok) refreshProject(slug, projectId);
  return result;
}

// --------------------------------------------------------- project templates ----

const templateSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name the template.').max(200),
  description: z.string().trim().max(2000).default(''),
  body: projectTemplateBodySchema,
});

export async function saveProjectTemplateAction(
  slug: string,
  id: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const data = parseInput(templateSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const row = { name: data.name, description: data.description || null, body: data.body };
    if (id) {
      const { data: updated, error } = await supabase
        .from('project_templates')
        .update(row)
        .eq('id', uuid.parse(id))
        .eq('workspace_id', ctx.workspace.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) throw new AppError('NOT_FOUND', 'We could not find that template.');
      return { id: updated.id };
    }
    const { data: created, error } = await supabase
      .from('project_templates')
      .insert({ ...row, workspace_id: ctx.workspace.id, created_by: ctx.user.id })
      .select('id')
      .single();
    if (error) throw error;
    return { id: created.id };
  });
  if (result.ok) revalidatePath(`/app/${slug}/projects/templates`);
  return result;
}

export async function deleteProjectTemplateAction(
  slug: string,
  id: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const supabase = await createClient();
    const { error } = await supabase
      .from('project_templates')
      .delete()
      .eq('id', uuid.parse(id))
      .eq('workspace_id', ctx.workspace.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/projects/templates`);
  return result;
}
